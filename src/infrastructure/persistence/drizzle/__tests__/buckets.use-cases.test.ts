import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-a";
const USER_B = "user-b";

describe("Casos de uso de Cubos Patrimoniales S38 (SQLite :memory: con migraciones reales)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-04-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  describe("UpdateBucketTargets", () => {
    it("persiste atómicamente los 4 cubos en orden canónico, soporta upsert idempotente y aísla por userId", async () => {
      // Enviados desordenados para comprobar normalización de orden 1..4
      const first = await container.useCases.buckets.updateTargets.execute(
        USER_A,
        {
          targets: [
            {
              bucketKey: "alternatives_illiquid",
              targetBps: 1000,
              toleranceBps: 300,
            },
            {
              bucketKey: "liquid_growth",
              targetBps: 4000,
              toleranceBps: 500,
            },
            {
              bucketKey: "safety_liquidity",
              targetBps: 1500,
              toleranceBps: 400,
            },
            {
              bucketKey: "defensive_income",
              targetBps: 3500,
              toleranceBps: 500,
            },
          ],
        },
      );

      expect(first.targets.map((t) => t.bucketKey)).toEqual([
        "safety_liquidity",
        "defensive_income",
        "liquid_growth",
        "alternatives_illiquid",
      ]);
      expect(first.targets[0]).toEqual({
        bucketKey: "safety_liquidity",
        targetBps: 1500,
        toleranceBps: 400,
        updatedAt: "2026-04-01T10:00:00.000Z",
      });

      // Segundo guardado (upsert) en otro instante
      clock.setIso("2026-04-02T15:30:00.000Z");
      const second = await container.useCases.buckets.updateTargets.execute(
        USER_A,
        {
          targets: [
            {
              bucketKey: "safety_liquidity",
              targetBps: 2000,
              toleranceBps: 250,
            },
            {
              bucketKey: "defensive_income",
              targetBps: 3000,
              toleranceBps: 500,
            },
            {
              bucketKey: "liquid_growth",
              targetBps: 4000,
              toleranceBps: 500,
            },
            {
              bucketKey: "alternatives_illiquid",
              targetBps: 1000,
              toleranceBps: 500,
            },
          ],
        },
      );

      expect(second.targets[0]?.targetBps).toBe(2000);
      expect(second.targets[0]?.updatedAt).toBe("2026-04-02T15:30:00.000Z");

      // Verificar estado real en BD y aislamiento de USER_B
      const storedA = await container.repositories.bucketTargets.findAll(USER_A);
      expect(storedA).toHaveLength(4);
      expect(storedA[0]?.targetBps).toBe(2000);
      expect(storedA[1]?.targetBps).toBe(3000);

      const storedB = await container.repositories.bucketTargets.findAll(USER_B);
      expect(storedB).toHaveLength(0);
    });

    it("rechaza suma distinta de 10000 bps sin alterar el estado previamente persistido", async () => {
      await container.useCases.buckets.updateTargets.execute(USER_A, {
        targets: [
          { bucketKey: "safety_liquidity", targetBps: 1500, toleranceBps: 500 },
          { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
          { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
          {
            bucketKey: "alternatives_illiquid",
            targetBps: 1000,
            toleranceBps: 500,
          },
        ],
      });

      await expect(
        container.useCases.buckets.updateTargets.execute(USER_A, {
          targets: [
            {
              bucketKey: "safety_liquidity",
              targetBps: 2000,
              toleranceBps: 500,
            },
            {
              bucketKey: "defensive_income",
              targetBps: 3500,
              toleranceBps: 500,
            },
            { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
            {
              bucketKey: "alternatives_illiquid",
              targetBps: 1000,
              toleranceBps: 500,
            },
          ],
        }),
      ).rejects.toThrow();

      const stored = await container.repositories.bucketTargets.findAll(USER_A);
      expect(stored[0]?.targetBps).toBe(1500);
    });
  });

  describe("BulkAssignBuckets", () => {
    it("actualiza cuentas y vehículos combinados en una transacción, soporta limpieza a null y no altera saldos", async () => {
      const acc = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 120_000,
        startMonth: "2026-01",
      });

      const veh = await container.useCases.vehicles.create.execute(USER_A, {
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
      });

      clock.setIso("2026-04-03T12:00:00.000Z");
      const result = await container.useCases.buckets.bulkAssign.execute(
        USER_A,
        {
          assignments: [
            {
              assetKind: "account",
              id: acc.id,
              bucketKey: "safety_liquidity",
              kidRiskLevel: 0,
            },
            {
              assetKind: "vehicle",
              id: veh.id,
              bucketKey: "liquid_growth",
              kidRiskLevel: 4,
            },
          ],
        },
      );

      expect(result).toEqual({
        updatedAccountsCount: 1,
        updatedVehiclesCount: 1,
      });

      const listedAcc = await container.useCases.accounts.list.execute(USER_A);
      expect(listedAcc.accounts[0]?.bucketKey).toBe("safety_liquidity");
      expect(listedAcc.accounts[0]?.kidRiskLevel).toBe(0);
      expect(listedAcc.accounts[0]?.currentBalanceCents).toBe(120_000);

      const listedVeh = await container.useCases.vehicles.list.execute(USER_A);
      expect(listedVeh.vehicles[0]?.bucketKey).toBe("liquid_growth");
      expect(listedVeh.vehicles[0]?.kidRiskLevel).toBe(4);
      expect(listedVeh.vehicles[0]?.currentValueCents).toBe(500_000);

      // Actualización parcial (solo limpiar bucketKey en cuenta, solo cambiar KID en vehículo)
      clock.setIso("2026-04-04T09:00:00.000Z");
      await container.useCases.buckets.bulkAssign.execute(USER_A, {
        assignments: [
          { assetKind: "account", id: acc.id, bucketKey: null },
          { assetKind: "vehicle", id: veh.id, kidRiskLevel: 5 },
        ],
      });

      const accAfter = await container.repositories.accounts.findById(
        USER_A,
        acc.id,
      );
      expect(accAfter?.bucketKey).toBeNull();
      expect(accAfter?.kidRiskLevel).toBe(0);

      const vehAfter = await container.repositories.vehicles.findById(
        USER_A,
        veh.id,
      );
      expect(vehAfter?.bucketKey).toBe("liquid_growth");
      expect(vehAfter?.kidRiskLevel).toBe(5);
    });

    it("hace rollback completo en SQLite si algún ID no existe o pertenece a otro usuario (404)", async () => {
      const accA = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta A",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      });
      const vehB = await container.useCases.vehicles.create.execute(USER_B, {
        name: "Vehículo Ajeno",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 200_000,
        startMonth: "2026-01",
      });

      // Lote donde el primero es válido (accA) y el segundo no existe
      await expect(
        container.useCases.buckets.bulkAssign.execute(USER_A, {
          assignments: [
            {
              assetKind: "account",
              id: accA.id,
              bucketKey: "safety_liquidity",
              kidRiskLevel: 0,
            },
            {
              assetKind: "vehicle",
              id: "00000000-0000-4000-8000-000000000000",
              bucketKey: "liquid_growth",
              kidRiskLevel: 4,
            },
          ],
        }),
      ).rejects.toThrow(NotFoundError);

      // Rollback real verificado: accA debe seguir sin cubo ni KID
      const accAfterMissing = await container.repositories.accounts.findById(
        USER_A,
        accA.id,
      );
      expect(accAfterMissing?.bucketKey).toBeNull();
      expect(accAfterMissing?.kidRiskLevel).toBeNull();

      // Lote donde el segundo pertenece a USER_B (aislamiento de usuario + rollback)
      await expect(
        container.useCases.buckets.bulkAssign.execute(USER_A, {
          assignments: [
            {
              assetKind: "account",
              id: accA.id,
              bucketKey: "defensive_income",
              kidRiskLevel: 1,
            },
            {
              assetKind: "vehicle",
              id: vehB.id,
              bucketKey: "liquid_growth",
              kidRiskLevel: 5,
            },
          ],
        }),
      ).rejects.toThrow(NotFoundError);

      const accAfterCrossUser = await container.repositories.accounts.findById(
        USER_A,
        accA.id,
      );
      expect(accAfterCrossUser?.bucketKey).toBeNull();
      expect(accAfterCrossUser?.kidRiskLevel).toBeNull();

      const vehBAfter = await container.repositories.vehicles.findById(
        USER_B,
        vehB.id,
      );
      expect(vehBAfter?.bucketKey).toBeNull();
      expect(vehBAfter?.kidRiskLevel).toBeNull();
    });
  });
});
