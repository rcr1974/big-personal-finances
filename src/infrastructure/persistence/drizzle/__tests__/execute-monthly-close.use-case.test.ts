import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CloseEmptyMonthUseCase,
  type CloseEmptyMonthRepositories,
} from "@/application/use-cases/monthly-close/CloseEmptyMonth";
import {
  ExecuteMonthlyCloseUseCase,
  type ExecuteMonthlyCloseRepositories,
} from "@/application/use-cases/monthly-close/ExecuteMonthlyClose";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import {
  monthlyFlows,
  valuations,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-s16-a";
const USER_B = "user-s16-b";

describe("Casos de uso de Cierre Mensual S16 sobre SQLite :memory:", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  describe("ExecuteMonthlyCloseUseCase", () => {
    it("cierra atómicamente 2 cuentas y 2 vehículos en 2026-11, sincroniza info en vehicles solo para el mes más reciente y devuelve resumen exacto", async () => {
      const checking = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Nómina",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 500_000,
          startMonth: "2026-09",
        },
      );
      const savings = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 200_000,
        startMonth: "2026-09",
      });

      const fund = await container.useCases.vehicles.create.execute(USER_A, {
        name: "MSCI World",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-09",
        infoUnits: "100",
        infoUnitPriceCents: 10_000,
      });
      const etf = await container.useCases.vehicles.create.execute(USER_A, {
        name: "VWCE",
        isinOrTicker: "IE00BK5BQT80",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      });

      clock.setIso("2026-11-30T20:00:00.000Z");

      const result = await container.useCases.monthlyClose.execute.execute(
        USER_A,
        {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: checking.id,
              incomeCents: 250_000,
              expenseCents: 150_000,
              adjustmentCents: 0,
            },
            {
              accountId: savings.id,
              incomeCents: 5_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: fund.id,
              totalValueCents: 1_100_000,
              infoUnits: "100",
              infoUnitPriceCents: 11_000,
            },
            {
              vehicleId: etf.id,
              totalValueCents: 550_000,
              infoUnits: "50",
              infoUnitPriceCents: 11_000,
            },
          ],
        },
      );

      expect(result.yearMonth).toBe("2026-11");
      expect(result.closedAccountsCount).toBe(2);
      expect(result.savedValuationsCount).toBe(2);

      // Before (2026-10): liquidez 700_000, cartera 1_500_000, patrimonio 2_200_000
      expect(result.summary.before).toEqual({
        liquidityCents: 700_000,
        portfolioCents: 1_500_000,
        netWorthCents: 2_200_000,
      });
      // After (2026-11): liquidez 805_000, cartera 1_650_000, patrimonio 2_455_000
      expect(result.summary.after).toEqual({
        liquidityCents: 805_000,
        portfolioCents: 1_650_000,
        netWorthCents: 2_455_000,
      });
      expect(result.summary.netWorthDeltaCents).toBe(255_000);
      expect(result.summary.monthlySavingsCents).toBe(105_000);
      expect(result.summary.anomalies).toEqual([]);

      // Todas las filas de monthly_flows en 2026-11 quedan con is_closed = true
      const persistedFlows =
        await container.repositories.monthlyFlows.findByMonth(
          USER_A,
          "2026-11",
        );
      expect(persistedFlows).toHaveLength(2);
      expect(persistedFlows.every((f) => f.isClosed)).toBe(true);

      // Todas las valoraciones se guardan y vehicles se sincroniza porque 2026-11 es el mes más reciente
      const persistedValuations =
        await container.repositories.valuations.findAll(USER_A);
      expect(persistedValuations).toHaveLength(2);

      const syncedFund = await container.repositories.vehicles.findById(
        USER_A,
        fund.id,
      );
      expect(syncedFund?.infoUnits).toBe("100");
      expect(syncedFund?.infoUnitPriceCents).toBe(11_000);
      expect(syncedFund?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");

      const syncedEtf = await container.repositories.vehicles.findById(
        USER_A,
        etf.id,
      );
      expect(syncedEtf?.infoUnits).toBe("50");
      expect(syncedEtf?.infoUnitPriceCents).toBe(11_000);
      expect(syncedEtf?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");

      // Cierre retroactivo de 2026-10 NO debe sobrescribir infoUnits/infoUnitPriceCents de 2026-11 en vehicles
      clock.setIso("2026-12-01T09:00:00.000Z");
      await container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-10",
        flows: [
          {
            accountId: checking.id,
            incomeCents: 200_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
          {
            accountId: savings.id,
            incomeCents: 0,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: fund.id,
            totalValueCents: 1_020_000,
            infoUnits: "98",
            infoUnitPriceCents: 10_408,
          },
        ],
      });

      const fundAfterRetro = await container.repositories.vehicles.findById(
        USER_A,
        fund.id,
      );
      expect(fundAfterRetro?.infoUnits).toBe("100");
      expect(fundAfterRetro?.infoUnitPriceCents).toBe(11_000);
      expect(fundAfterRetro?.infoUpdatedAt).toBe("2026-11-30T20:00:00.000Z");
    });

    it("cierra también cuentas visibles del mes omitidas del payload y permite cerrar aunque existan anomalías ±25%", async () => {
      const mainAcc = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Principal",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 400_000,
        startMonth: "2026-10",
      });
      const quietAcc = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Colchón",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 100_000,
          startMonth: "2026-10",
        },
      );
      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "ETF Global",
        isinOrTicker: "VWCE",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 1_000_000,
        startMonth: "2026-10",
      });

      // Cuenta principal cae -37,5% (400k -> 250k) y vehículo sube +30% (1.000k -> 1.300k):
      // ambas anomalías NO bloquean el cierre; quietAcc no viene en flows pero es visible y se cierra en 0/0/0.
      const result = await container.useCases.monthlyClose.execute.execute(
        USER_A,
        {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: mainAcc.id,
              incomeCents: 0,
              expenseCents: 150_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: vehicle.id,
              totalValueCents: 1_300_000,
            },
          ],
        },
      );

      expect(result.closedAccountsCount).toBe(2);
      expect(result.savedValuationsCount).toBe(1);
      expect(result.summary.anomalies).toHaveLength(2);
      expect(result.summary.anomalies.map((a) => a.code)).toEqual([
        "ACCOUNT_BALANCE_ANOMALY",
        "VEHICLE_VALUATION_ANOMALY",
      ]);

      const quietFlow =
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          quietAcc.id,
          "2026-11",
        );
      expect(quietFlow).not.toBeNull();
      expect(quietFlow?.isClosed).toBe(true);
      expect(quietFlow?.incomeCents).toBe(0);
      expect(quietFlow?.expenseCents).toBe(0);

      const draft = await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
      expect(draft.isMonthClosed).toBe(true);
    });

    it("lanza NotFoundError ante entidades ajenas y ValidationError ante yearMonth < startMonth o duplicados sin escribir nada", async () => {
      const ownAcc = await container.useCases.accounts.create.execute(USER_A, {
        name: "Propia",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-11",
      });
      const foreignAcc = await container.useCases.accounts.create.execute(
        USER_B,
        {
          name: "Ajena",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-10",
        },
      );
      const foreignVeh = await container.useCases.vehicles.create.execute(
        USER_B,
        {
          name: "Fondo Ajeno",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 500_000,
          startMonth: "2026-10",
        },
      );

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: foreignAcc.id,
              incomeCents: 0,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: ownAcc.id,
              incomeCents: 100_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: foreignVeh.id,
              totalValueCents: 500_000,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-10",
          flows: [
            {
              accountId: ownAcc.id,
              incomeCents: 0,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: ownAcc.id,
              incomeCents: 10_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
            {
              accountId: ownAcc.id,
              incomeCents: 20_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      expect(
        await container.repositories.monthlyFlows.findAll(USER_A),
      ).toHaveLength(0);
      expect(
        await container.repositories.valuations.findAll(USER_A),
      ).toHaveLength(0);
    });

    it("lanza ConflictError ante vehículo archivado (incluyendo liquidado en el mismo mes) o cuenta archivada antes de targetMonth", async () => {
      const checking = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Principal",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-09",
        },
      );
      const archivedAcc = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Cerrada",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 0,
          startMonth: "2026-09",
        },
      );
      const liquidatedVeh = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo Liquidado",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 500_000,
          startMonth: "2026-09",
        },
      );

      clock.setIso("2026-09-25T10:00:00.000Z");
      await container.useCases.accounts.archive.execute(USER_A, archivedAcc.id);

      clock.setIso("2026-11-10T10:00:00.000Z");
      await container.useCases.transactions.record.execute(USER_A, {
        date: "2026-11-10",
        type: "sell",
        sourceVehicleId: liquidatedVeh.id,
        targetAccountId: checking.id,
        amountCents: 520_000,
        isFullLiquidation: true,
      });

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: checking.id,
              incomeCents: 100_000,
              expenseCents: 50_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: liquidatedVeh.id,
              totalValueCents: 100_000,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        container.useCases.monthlyClose.execute.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: archivedAcc.id,
              incomeCents: 10_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      // Verificamos que la valoración de liquidación (0 €) sigue intacta y ningún flujo se cerró
      const liqVal =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          liquidatedVeh.id,
          "2026-11",
        );
      expect(liqVal?.totalValueCents).toBe(0);
      expect(
        await container.repositories.monthlyFlows.findAll(USER_A),
      ).toHaveLength(0);
    });

    it("ROLLBACK REAL: si falla al guardar la segunda valoración, revierte 100% los flujos cerrados, la primera valoración y la sincronización de vehicles en SQLite", async () => {
      const accountNoDraft = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Sin Borrador",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 200_000,
          startMonth: "2026-10",
        },
      );
      const accountWithDraft = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Con Borrador",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 500_000,
          startMonth: "2026-10",
        },
      );

      // Guardamos un borrador abierto previo (isClosed = false) en accountWithDraft
      await container.repositories.monthlyFlows.upsert(
        USER_A,
        createMonthlyFlow({
          id: "draft-flow-2026-11",
          userId: USER_A,
          accountId: accountWithDraft.id,
          yearMonth: "2026-11",
          incomeCents: 10_000,
          expenseCents: 2_000,
          adjustmentCents: 0,
          isClosed: false,
          nowIso: "2026-11-10T10:00:00.000Z",
        }),
      );

      const vehicle1 = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo 1",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 1_000_000,
          startMonth: "2026-10",
          infoUnits: "100",
          infoUnitPriceCents: 10_000,
        },
      );
      const vehicle2 = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo 2",
          type: "etf",
          institution: "DEGIRO",
          initialValueCents: 500_000,
          startMonth: "2026-10",
        },
      );

      const originalVehicle1InfoUpdatedAt = vehicle1.infoUpdatedAt;
      clock.setIso("2026-11-30T22:00:00.000Z");

      let flowsUpsertedCount = 0;
      let valuationUpsertAttempt = 0;
      let vehicle1Updated = false;

      const failingUnitOfWork =
        new DrizzleUnitOfWork<ExecuteMonthlyCloseRepositories>(
          container.db,
          (tx) => {
            const flowRepo = new DrizzleMonthlyFlowRepository(tx);
            const valRepo = new DrizzleValuationRepository(tx);
            const vehRepo = new DrizzleVehicleRepository(tx);

            return {
              accounts: new DrizzleAccountRepository(tx),
              monthlyFlows: {
                findUpToMonth: (uid, ym) => flowRepo.findUpToMonth(uid, ym),
                upsert: async (uid, flow) => {
                  await flowRepo.upsert(uid, flow);
                  flowsUpsertedCount += 1;
                },
              },
              vehicles: {
                findAll: (uid, filters) => vehRepo.findAll(uid, filters),
                update: async (uid, vehicle) => {
                  await vehRepo.update(uid, vehicle);
                  if (vehicle.id === vehicle1.id) {
                    vehicle1Updated = true;
                  }
                },
              },
              valuations: {
                findAll: (uid) => valRepo.findAll(uid),
                findLatestByVehicle: (uid, vid) =>
                  valRepo.findLatestByVehicle(uid, vid),
                upsert: async (uid, valuation) => {
                  valuationUpsertAttempt += 1;
                  if (valuationUpsertAttempt === 2) {
                    throw new Error(
                      "Fallo controlado al guardar segunda valoración",
                    );
                  }
                  await valRepo.upsert(uid, valuation);
                },
              },
              transactions: new DrizzleCapitalTransactionRepository(tx),
              appSettings: new DrizzleAppSettingsRepository(tx),
            };
          },
        );

      const useCase = new ExecuteMonthlyCloseUseCase(failingUnitOfWork, clock);

      await expect(
        useCase.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: accountNoDraft.id,
              incomeCents: 250_000,
              expenseCents: 150_000,
              adjustmentCents: 0,
            },
            {
              accountId: accountWithDraft.id,
              incomeCents: 50_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: vehicle1.id,
              totalValueCents: 1_150_000,
              infoUnits: "100",
              infoUnitPriceCents: 11_500,
            },
            {
              vehicleId: vehicle2.id,
              totalValueCents: 540_000,
            },
          ],
        }),
      ).rejects.toThrow("Fallo controlado al guardar segunda valoración");

      // Confirmamos que antes del fallo las escrituras sí se ejecutaron dentro de la transacción
      expect(flowsUpsertedCount).toBe(2);
      expect(valuationUpsertAttempt).toBe(2);
      expect(vehicle1Updated).toBe(true);

      // Verificación real sobre SQLite tras rollback:
      // 1. monthly_flows: ninguna fila cerrada; solo permanece intacto el borrador abierto previo
      const flowRows = await container.db
        .select()
        .from(monthlyFlows)
        .where(eq(monthlyFlows.userId, USER_A));
      expect(flowRows).toHaveLength(1);
      expect(flowRows[0]).toMatchObject({
        id: "draft-flow-2026-11",
        accountId: accountWithDraft.id,
        incomeCents: 10_000,
        expenseCents: 2_000,
        isClosed: false,
      });

      // 2. valuations: 0 filas persistidas (ni siquiera la 1.ª valoración)
      const valRows = await container.db
        .select()
        .from(valuations)
        .where(eq(valuations.userId, USER_A));
      expect(valRows).toHaveLength(0);

      // 3. vehicles: vehicle1 conserva intactos sus datos informativos previos
      const vehicle1After = await container.repositories.vehicles.findById(
        USER_A,
        vehicle1.id,
      );
      expect(vehicle1After?.infoUnits).toBe("100");
      expect(vehicle1After?.infoUnitPriceCents).toBe(10_000);
      expect(vehicle1After?.infoUpdatedAt).toBe(originalVehicle1InfoUpdatedAt);
    });
  });

  describe("CloseEmptyMonthUseCase", () => {
    it("cierra cuentas visibles (0/0/0 o preservando borrador), arrastra valoraciones carry-forward sin sobrescribir explícitas y vacía skippedMonths", async () => {
      const accEmpty = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Sin Actividad",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 200_000,
          startMonth: "2026-09",
        },
      );
      const accWithDraft = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Con Borrador",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 100_000,
          startMonth: "2026-09",
        },
      );
      const accFuture = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Noviembre",
          institution: "Revolut",
          type: "checking",
          initialBalanceCents: 50_000,
          startMonth: "2026-11",
        },
      );

      const vehCarry = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "MSCI World",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 1_000_000,
          startMonth: "2026-09",
          infoUnits: "100",
          infoUnitPriceCents: 10_000,
        },
      );
      const vehExplicit = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "ETF Europa",
          type: "etf",
          institution: "DEGIRO",
          initialValueCents: 500_000,
          startMonth: "2026-09",
        },
      );
      const vehArchivedEarlier =
        await container.useCases.vehicles.create.execute(USER_A, {
          name: "Fondo Liquidado",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-09",
        });

      // Archivamos vehArchivedEarlier en 2026-09 (no debe ser visible en 2026-10)
      clock.setIso("2026-09-25T10:00:00.000Z");
      await container.useCases.vehicles.archive.execute(
        USER_A,
        vehArchivedEarlier.id,
      );

      // Cerramos 2026-09 y guardamos valoración de vehCarry en 2026-09
      clock.setIso("2026-09-30T18:00:00.000Z");
      await container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-09",
        flows: [
          {
            accountId: accEmpty.id,
            incomeCents: 200_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
          {
            accountId: accWithDraft.id,
            incomeCents: 0,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: vehCarry.id,
            totalValueCents: 1_080_000,
            infoUnits: "100",
            infoUnitPriceCents: 10_800,
          },
        ],
      });

      // Borrador abierto en 2026-10 para accWithDraft y valoración explícita en 2026-10 para vehExplicit
      clock.setIso("2026-10-20T12:00:00.000Z");
      await container.useCases.monthlyClose.saveDraft.execute(USER_A, {
        yearMonth: "2026-10",
        flows: [
          {
            accountId: accWithDraft.id,
            incomeCents: 15_000,
            expenseCents: 5_000,
            adjustmentCents: 200,
          },
        ],
        valuations: [
          {
            vehicleId: vehExplicit.id,
            totalValueCents: 525_000,
            infoUnits: "25",
            infoUnitPriceCents: 21_000,
          },
        ],
      });

      // Cuenta de otro usuario que NO debe tocarse
      const foreignAcc = await container.useCases.accounts.create.execute(
        USER_B,
        {
          name: "Ajena",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-09",
        },
      );

      // Comprobamos antes que 2026-10 figura como mes saltado al consultar 2026-11
      clock.setIso("2026-11-15T10:00:00.000Z");
      const draftBefore = await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
      expect(draftBefore.skippedMonths).toEqual(["2026-10"]);

      // Cerramos 2026-10 sin actividad
      const closeEmptyResult =
        await container.useCases.monthlyClose.closeEmpty.execute(USER_A, {
          yearMonth: "2026-10",
        });

      expect(closeEmptyResult).toEqual({
        yearMonth: "2026-10",
        closedAccountsCount: 2,
        carriedValuationsCount: 1,
      });

      // accEmpty -> 0/0/0 con isClosed=true
      const emptyFlow =
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          accEmpty.id,
          "2026-10",
        );
      expect(emptyFlow).toMatchObject({
        incomeCents: 0,
        expenseCents: 0,
        adjustmentCents: 0,
        isClosed: true,
      });

      // accWithDraft -> conserva importes del borrador y marca isClosed=true
      const draftFlowClosed =
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          accWithDraft.id,
          "2026-10",
        );
      expect(draftFlowClosed).toMatchObject({
        incomeCents: 15_000,
        expenseCents: 5_000,
        adjustmentCents: 200,
        isClosed: true,
      });

      // accFuture -> no existía en 2026-10
      expect(
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          accFuture.id,
          "2026-10",
        ),
      ).toBeNull();

      // vehCarry -> valoración carry-forward heredada de 2026-09
      const carriedVal =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          vehCarry.id,
          "2026-10",
        );
      expect(carriedVal).toMatchObject({
        totalValueCents: 1_080_000,
        infoUnits: "100",
        infoUnitPriceCents: 10_800,
      });

      // vehExplicit -> valoración explícita intacta
      const explicitVal =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          vehExplicit.id,
          "2026-10",
        );
      expect(explicitVal).toMatchObject({
        totalValueCents: 525_000,
        infoUnits: "25",
        infoUnitPriceCents: 21_000,
      });

      // vehArchivedEarlier -> no tiene valoración en 2026-10
      expect(
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          vehArchivedEarlier.id,
          "2026-10",
        ),
      ).toBeNull();

      // Aislamiento userId: cuenta de USER_B intacta
      expect(
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_B,
          foreignAcc.id,
          "2026-10",
        ),
      ).toBeNull();

      // Después del cierre vacío, GetMonthlyCloseDraft("2026-11") devuelve skippedMonths: []
      const draftAfter = await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
      expect(draftAfter.skippedMonths).toEqual([]);
    });

    it("arrastra initialValueCents e info inicial del vehículo cuando no existen valoraciones previas", async () => {
      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Inicial",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 750_000,
        startMonth: "2026-10",
        infoUnits: "75",
        infoUnitPriceCents: 10_000,
      });

      const result = await container.useCases.monthlyClose.closeEmpty.execute(
        USER_A,
        { yearMonth: "2026-10" },
      );

      expect(result).toEqual({
        yearMonth: "2026-10",
        closedAccountsCount: 0,
        carriedValuationsCount: 1,
      });

      const carried =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_A,
          vehicle.id,
          "2026-10",
        );
      expect(carried).toMatchObject({
        totalValueCents: 750_000,
        infoUnits: "75",
        infoUnitPriceCents: 10_000,
      });

      // Tras CloseEmptyMonth("2026-10") sin cuentas, 2026-10 ya NO figura como mes saltado al consultar 2026-11
      const novDraft = await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
      expect(novDraft.skippedMonths).toEqual([]);
    });

    it("ROLLBACK REAL: si falla al arrastrar una valoración tras cerrar cuentas, revierte 100% en SQLite", async () => {
      await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Rollback Empty",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      });
      await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Rollback Empty",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      });

      let flowsClosed = 0;

      const failingUow = new DrizzleUnitOfWork<CloseEmptyMonthRepositories>(
        container.db,
        (tx) => {
          const flowRepo = new DrizzleMonthlyFlowRepository(tx);
          const valRepo = new DrizzleValuationRepository(tx);
          return {
            accounts: new DrizzleAccountRepository(tx),
            monthlyFlows: {
              findUpToMonth: (uid, ym) => flowRepo.findUpToMonth(uid, ym),
              upsert: async (uid, flow) => {
                await flowRepo.upsert(uid, flow);
                flowsClosed += 1;
              },
            },
            vehicles: new DrizzleVehicleRepository(tx),
            valuations: {
              findAll: (uid) => valRepo.findAll(uid),
              findLatestByVehicle: (uid, vid) =>
                valRepo.findLatestByVehicle(uid, vid),
              upsert: async () => {
                throw new Error("Fallo real al arrastrar valoración en CloseEmptyMonth");
              },
            },
            transactions: new DrizzleCapitalTransactionRepository(tx),
          };
        },
      );

      const useCase = new CloseEmptyMonthUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_A, { yearMonth: "2026-10" }),
      ).rejects.toThrow("Fallo real al arrastrar valoración en CloseEmptyMonth");

      expect(flowsClosed).toBe(1);

      const persistedFlows = await container.db
        .select()
        .from(monthlyFlows)
        .where(eq(monthlyFlows.userId, USER_A));
      expect(persistedFlows).toHaveLength(0);

      const persistedVals = await container.db
        .select()
        .from(valuations)
        .where(eq(valuations.userId, USER_A));
      expect(persistedVals).toHaveLength(0);
    });
  });
});
