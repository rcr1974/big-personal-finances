import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  UpdateBucketTargetsUseCase,
  type UpdateBucketTargetsRepositories,
} from "@/application/use-cases/buckets";
import { NotFoundError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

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

    it("hace rollback completo en SQLite si falla a mitad de la transacción al actualizar los 4 cubos", async () => {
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

      const failingUow =
        new DrizzleUnitOfWork<UpdateBucketTargetsRepositories>(
          container.db,
          (tx) => {
            const realRepo = new DrizzleBucketTargetRepository(tx);
            return {
              bucketTargets: {
                upsertMany: async (uid, targets) => {
                  await realRepo.upsertMany(uid, targets.slice(0, 2));
                  throw new Error(
                    "Fallo controlado tras persistir 2 de 4 objetivos de cubos",
                  );
                },
              },
            };
          },
        );

      const useCase = new UpdateBucketTargetsUseCase(failingUow, clock);
      clock.setIso("2026-04-05T12:00:00.000Z");

      await expect(
        useCase.execute(USER_A, {
          targets: [
            {
              bucketKey: "safety_liquidity",
              targetBps: 2500,
              toleranceBps: 300,
            },
            {
              bucketKey: "defensive_income",
              targetBps: 2500,
              toleranceBps: 300,
            },
            { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
            {
              bucketKey: "alternatives_illiquid",
              targetBps: 1000,
              toleranceBps: 500,
            },
          ],
        }),
      ).rejects.toThrow(
        "Fallo controlado tras persistir 2 de 4 objetivos de cubos",
      );

      // Rollback real verificado: los 4 cubos conservan intactos sus valores anteriores
      const storedAfterRollback =
        await container.repositories.bucketTargets.findAll(USER_A);
      expect(storedAfterRollback.map((t) => t.targetBps)).toEqual([
        1500, 3500, 4000, 1000,
      ]);
      expect(storedAfterRollback.map((t) => t.toleranceBps)).toEqual([
        500, 500, 500, 500,
      ]);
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

  describe("GetBucketsOverview (S39)", () => {
    it("cuadra al céntimo con GetDashboardSnapshot, refleja objetivos custom, asignaciones y calcula YTD + histórico en SQLite real", async () => {
      // Crear cuentas y vehículos con actividad en 2025 y 2026
      const accSafety = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Remunerada",
          institution: "MyInvestor",
          type: "savings",
          initialBalanceCents: 1_000_000,
          startMonth: "2025-01",
          bucketKey: "safety_liquidity",
          kidRiskLevel: 0,
        },
      );
      const accNegative = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Descubierto",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: -25_000,
          startMonth: "2025-01",
          bucketKey: "safety_liquidity",
          kidRiskLevel: 0,
        },
      );
      const vehDef = await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Renta Fija",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2025-01",
        bucketKey: "defensive_income",
        kidRiskLevel: 2,
      });
      const vehGrowth = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Vanguard Global Stock",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-02",
          bucketKey: null,
          kidRiskLevel: null,
        },
      );

      // Flujo 2025-12 cerrado (+100_000 ahorro neto en accSafety)
      await container.useCases.monthlyFlows.upsert.execute(
        USER_A,
        accSafety.id,
        "2025-12",
        {
          incomeCents: 250_000,
          expenseCents: 150_000,
          adjustmentCents: 0,
        },
      );

      // Valoraciones reales 2025-12 y 2026-04 + switch 2026-02 entre vehDef y vehGrowth
      await container.useCases.valuations.upsert.execute(
        USER_A,
        vehDef.id,
        "2025-12",
        { totalValueCents: 1_050_000 },
      );
      await container.useCases.transactions.record.execute(USER_A, {
        date: "2026-02-10",
        type: "switch",
        sourceVehicleId: vehDef.id,
        targetVehicleId: vehGrowth.id,
        amountCents: 400_000,
      });
      await container.useCases.valuations.upsert.execute(
        USER_A,
        vehDef.id,
        "2026-04",
        { totalValueCents: 670_000 },
      );
      await container.useCases.valuations.upsert.execute(
        USER_A,
        vehGrowth.id,
        "2026-04",
        { totalValueCents: 440_000 },
      );

      // 1. Antes de asignar vehGrowth ni guardar objetivos custom
      const initialOverview =
        await container.useCases.buckets.getOverview.execute(USER_A);
      const dashboardSnapshot =
        await container.useCases.dashboard.getSnapshot.execute(USER_A);

      // Cuadre exacto al céntimo con el patrimonio positivo del Dashboard (excluyendo accNegative)
      expect(initialOverview.kpis.totalPositiveAssetsCents).toBe(
        dashboardSnapshot.distribution.totalPositiveAssetsCents,
      );
      expect(initialOverview.kpis.totalPositiveAssetsCents).toBe(2_210_000);
      expect(initialOverview.hasData).toBe(true);
      expect(initialOverview.hasCustomTargets).toBe(false);
      expect(initialOverview.unassigned.assetsCount).toBe(1);
      expect(initialOverview.unassigned.valueCents).toBe(440_000);
      expect(initialOverview.kpis.missingKidAssetsCount).toBe(1);
      expect(
        initialOverview.allAssignableAssets.some((a) => a.id === accNegative.id),
      ).toBe(true);

      // 2. Asignar vehGrowth a liquid_growth (KID 5) y guardar objetivos custom
      await container.useCases.buckets.bulkAssign.execute(USER_A, {
        assignments: [
          {
            assetKind: "vehicle",
            id: vehGrowth.id,
            bucketKey: "liquid_growth",
            kidRiskLevel: 5,
          },
        ],
      });
      await container.useCases.buckets.updateTargets.execute(USER_A, {
        targets: [
          { bucketKey: "safety_liquidity", targetBps: 5000, toleranceBps: 500 },
          { bucketKey: "defensive_income", targetBps: 3000, toleranceBps: 500 },
          { bucketKey: "liquid_growth", targetBps: 2000, toleranceBps: 500 },
          {
            bucketKey: "alternatives_illiquid",
            targetBps: 0,
            toleranceBps: 500,
          },
        ],
      });

      const updatedOverview =
        await container.useCases.buckets.getOverview.execute(USER_A);
      expect(updatedOverview.hasCustomTargets).toBe(true);
      expect(updatedOverview.unassigned.assetsCount).toBe(0);
      expect(updatedOverview.kpis.missingKidAssetsCount).toBe(0);
      expect(updatedOverview.kpis.rebalanceRequiredCount).toBe(0);

      // Verificar rendimiento anual YTD (2026) + histórico (2025)
      expect(updatedOverview.annualPerformance.map((r) => r.year)).toEqual([
        2026, 2025,
      ]);
      expect(updatedOverview.annualPerformance[0]?.isYtd).toBe(true);
      expect(
        updatedOverview.annualPerformance[0]?.byBucket.safety_liquidity
          .gainLossCents,
      ).toBe(0);
      expect(
        updatedOverview.annualPerformance[0]?.byBucket.defensive_income
          .returnBps,
      ).toBe(250);
      expect(
        updatedOverview.annualPerformance[0]?.byBucket.liquid_growth.returnBps,
      ).toBe(1600);
      expect(updatedOverview.annualPerformance[0]?.total.gainLossCents).toBe(
        60_000,
      );
      expect(updatedOverview.annualPerformance[1]?.isYtd).toBe(false);
      expect(
        updatedOverview.annualPerformance[1]?.byBucket.defensive_income
          .returnBps,
      ).toBe(500);

      // Aislamiento de USER_B (sin datos)
      const userBOverview =
        await container.useCases.buckets.getOverview.execute(USER_B);
      expect(userBOverview.hasData).toBe(false);
      expect(userBOverview.kpis.totalPositiveAssetsCents).toBe(0);
    });
  });
});
