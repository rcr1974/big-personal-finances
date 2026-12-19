import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SaveMonthlyCloseDraftUseCase,
  type SaveMonthlyCloseDraftRepositories,
} from "@/application/use-cases/monthly-close/SaveMonthlyCloseDraft";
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
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import {
  monthlyFlows,
  valuations,
} from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-a";
const USER_B = "user-b";

describe("Casos de uso de Cierre Mensual S15 sobre SQLite :memory:", () => {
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

  describe("GetMonthlyCloseDraftUseCase", () => {
    it("sugiere L.next() cuando hay mes cerrado y detecta skippedMonths al pedir un mes posterior", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 300_000,
        startMonth: "2026-09",
      });

      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "MSCI World",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-09",
        infoUnits: "100",
        infoUnitPriceCents: 10_000,
      });

      // Cerramos 2026-09 directamente en monthly_flows y guardamos valoración de 2026-09
      await container.repositories.monthlyFlows.upsert(
        USER_A,
        createMonthlyFlow({
          id: crypto.randomUUID(),
          userId: USER_A,
          accountId: account.id,
          yearMonth: "2026-09",
          incomeCents: 250_000,
          expenseCents: 150_000,
          adjustmentCents: 0,
          isClosed: true,
          nowIso: clock.nowIso(),
        }),
      );
      await container.useCases.valuations.upsert.execute(
        USER_A,
        vehicle.id,
        "2026-09",
        {
          totalValueCents: 1_050_000,
          infoUnits: "100",
          infoUnitPriceCents: 10_500,
        },
      );

      // Compra en 2026-11 para comprobar transactions y netVehicleFlowsInMonthCents
      await container.useCases.transactions.record.execute(USER_A, {
        date: "2026-11-05",
        type: "buy",
        sourceAccountId: account.id,
        targetVehicleId: vehicle.id,
        amountCents: 100_000,
        notes: "Aportación mensual",
      });

      // Datos de otro usuario no deben contaminar el borrador
      await container.useCases.accounts.create.execute(USER_B, {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 999_999,
        startMonth: "2026-01",
      });

      // Sin ?yearMonth: L = 2026-09, clock = 2026-11 -> sugiere 2026-10
      const suggestedDraft =
        await container.useCases.monthlyClose.getDraft.execute(USER_A);
      expect(suggestedDraft.yearMonth).toBe("2026-10");
      expect(suggestedDraft.isMonthClosed).toBe(false);
      expect(suggestedDraft.skippedMonths).toEqual([]);
      expect(suggestedDraft.transactions).toEqual([]);
      expect(suggestedDraft.accountFlows).toHaveLength(1);
      expect(suggestedDraft.accountFlows[0]?.openingBalanceCents).toBe(400_000);
      expect(suggestedDraft.vehicleValuations).toHaveLength(1);
      expect(suggestedDraft.vehicleValuations[0]).toMatchObject({
        vehicleId: vehicle.id,
        previousValueCents: 1_050_000,
        netVehicleFlowsInMonthCents: 0,
        totalValueCents: 1_050_000,
        hasExplicitValuation: false,
        infoUnits: "100",
        infoUnitPriceCents: 10_500,
      });

      // Con ?yearMonth=2026-11: detecta 2026-10 como mes saltado e incluye compra de noviembre
      const novDraft = await container.useCases.monthlyClose.getDraft.execute(
        USER_A,
        "2026-11",
      );
      expect(novDraft.yearMonth).toBe("2026-11");
      expect(novDraft.skippedMonths).toEqual(["2026-10"]);
      expect(novDraft.transactions).toHaveLength(1);
      expect(novDraft.transactions[0]?.sourceAccountName).toBe("Cuenta Nómina");
      expect(novDraft.transactions[0]?.targetVehicleName).toBe("MSCI World");
      expect(novDraft.vehicleValuations[0]).toMatchObject({
        previousValueCents: 1_050_000,
        netVehicleFlowsInMonthCents: 100_000,
        totalValueCents: 1_050_000,
        hasExplicitValuation: false,
      });
    });

    it("acota el mes sugerido a clock.currentYearMonth() si el mes actual ya está cerrado y usa startMonth si no hay meses cerrados", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Principal",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      });

      // Sin ningún mes cerrado -> sugiere clock (2026-11) y skippedMonths = [2026-09, 2026-10]
      const initialDraft =
        await container.useCases.monthlyClose.getDraft.execute(USER_A);
      expect(initialDraft.yearMonth).toBe("2026-11");
      expect(initialDraft.skippedMonths).toEqual(["2026-09", "2026-10"]);

      // Cerramos 2026-11 -> L.next() sería 2026-12 > clock (2026-11), se acota a 2026-11
      await container.repositories.monthlyFlows.upsert(
        USER_A,
        createMonthlyFlow({
          id: crypto.randomUUID(),
          userId: USER_A,
          accountId: account.id,
          yearMonth: "2026-11",
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
          isClosed: true,
          nowIso: clock.nowIso(),
        }),
      );

      const clampedDraft =
        await container.useCases.monthlyClose.getDraft.execute(USER_A);
      expect(clampedDraft.yearMonth).toBe("2026-11");
      expect(clampedDraft.isMonthClosed).toBe(true);
      expect(clampedDraft.skippedMonths).toEqual([]);
    });

    it("detecta meses saltados con cuentas parcialmente cerradas, expone isArchived en vehículos liquidados y despeja skippedMonths en meses solo con vehículos", async () => {
      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Histórico",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      });

      const accLate1 = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Nueva 1",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-10",
        },
      );
      await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Nueva 2",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 200_000,
        startMonth: "2026-10",
      });

      // Solo una de las dos cuentas está cerrada en 2026-10 -> 2026-10 sigue pendiente
      await container.repositories.monthlyFlows.upsert(
        USER_A,
        createMonthlyFlow({
          id: crypto.randomUUID(),
          userId: USER_A,
          accountId: accLate1.id,
          yearMonth: "2026-10",
          incomeCents: 50_000,
          expenseCents: 10_000,
          adjustmentCents: 0,
          isClosed: true,
          nowIso: clock.nowIso(),
        }),
      );

      // 2026-09 tiene el vehículo sin valoración y 2026-10 solo tiene 1 de las 2 cuentas cerradas
      const draftBeforeEmpty =
        await container.useCases.monthlyClose.getDraft.execute(
          USER_A,
          "2026-11",
        );
      expect(draftBeforeEmpty.skippedMonths).toEqual(["2026-09", "2026-10"]);

      // Sin cuentas cerradas previas (solo 2026-09 con vehículo, cuenta en 2026-11):
      const vehicleOnlyUser = "user-vehicle-only";
      const soloVehicle = await container.useCases.vehicles.create.execute(
        vehicleOnlyUser,
        {
          name: "Plan Pensiones",
          isinOrTicker: null,
          type: "pension_plan",
          institution: "Indexa",
          initialValueCents: 400_000,
          startMonth: "2026-09",
        },
      );
      await container.useCases.accounts.create.execute(vehicleOnlyUser, {
        name: "Cuenta Noviembre",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-11",
      });

      const beforeCloseEmpty =
        await container.useCases.monthlyClose.getDraft.execute(
          vehicleOnlyUser,
          "2026-11",
        );
      expect(beforeCloseEmpty.skippedMonths).toEqual(["2026-09", "2026-10"]);

      await container.useCases.monthlyClose.closeEmpty.execute(
        vehicleOnlyUser,
        { yearMonth: "2026-09" },
      );

      const afterCloseSep =
        await container.useCases.monthlyClose.getDraft.execute(
          vehicleOnlyUser,
          "2026-11",
        );
      expect(afterCloseSep.skippedMonths).toEqual(["2026-10"]);

      const sepDraft = await container.useCases.monthlyClose.getDraft.execute(
        vehicleOnlyUser,
        "2026-09",
      );
      expect(sepDraft.isMonthClosed).toBe(true);
      expect(sepDraft.vehicleValuations[0]?.isArchived).toBe(false);

      // Venta total en 2026-11 deja el vehículo archivado con isArchived=true y valoración 0 €
      await container.useCases.transactions.record.execute(USER_A, {
        date: "2026-11-10",
        type: "sell",
        sourceVehicleId: vehicle.id,
        targetAccountId: accLate1.id,
        amountCents: 520_000,
        isFullLiquidation: true,
      });

      const novDraftWithArchived =
        await container.useCases.monthlyClose.getDraft.execute(
          USER_A,
          "2026-11",
        );
      const archivedRow = novDraftWithArchived.vehicleValuations.find(
        (v) => v.vehicleId === vehicle.id,
      );
      expect(archivedRow?.isArchived).toBe(true);
      expect(archivedRow?.totalValueCents).toBe(0);
      expect(soloVehicle.id).toBeTruthy();
    });
  });

  describe("PreviewMonthlyCloseUseCase", () => {
    it("simula before vs after, detecta anomalías ±25% sin falsos positivos y NO escribe en SQLite", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 400_000,
        startMonth: "2026-10",
      });

      const fundStable = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo Indexado",
          isinOrTicker: "IE00B03HD191",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 1_000_000,
          startMonth: "2026-10",
        },
      );

      const fundAnomaly = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "ETF Global",
          isinOrTicker: "VWCE",
          type: "etf",
          institution: "DEGIRO",
          initialValueCents: 1_000_000,
          startMonth: "2026-10",
        },
      );

      // Compra de 5.000 € en fundStable durante 2026-11 (pagada desde account)
      await container.useCases.transactions.record.execute(USER_A, {
        date: "2026-11-05",
        type: "buy",
        sourceAccountId: account.id,
        targetVehicleId: fundStable.id,
        amountCents: 500_000,
      });

      const flowsBefore =
        await container.repositories.monthlyFlows.findAll(USER_A);
      const valuationsBefore =
        await container.repositories.valuations.findAll(USER_A);
      expect(flowsBefore).toHaveLength(0);
      expect(valuationsBefore).toHaveLength(0);

      // Simulamos 2026-11:
      // - Cuenta: opening 4.000 €, income 4.000 €, expense 500 €, buy -5.000 € -> closing 2.500 € (-37,5% -> ANOMALÍA)
      // - fundStable: prev 10.000 € + buy 5.000 € = base 15.000 €, propuesto 15.500 € (+3,3% -> SIN anomalía)
      // - fundAnomaly: prev 10.000 € + 0 = base 10.000 €, propuesto 13.000 € (+30% -> ANOMALÍA)
      const preview = await container.useCases.monthlyClose.preview.execute(
        USER_A,
        {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: account.id,
              incomeCents: 400_000,
              expenseCents: 50_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: fundStable.id,
              totalValueCents: 1_550_000,
            },
            {
              vehicleId: fundAnomaly.id,
              totalValueCents: 1_300_000,
            },
          ],
        },
      );

      // Before (2026-10): liquidez 400_000, cartera 2_000_000, patrimonio 2_400_000
      expect(preview.yearMonth).toBe("2026-11");
      expect(preview.before).toEqual({
        liquidityCents: 400_000,
        portfolioCents: 2_000_000,
        netWorthCents: 2_400_000,
      });
      // After (2026-11): liquidez 250_000, cartera 2_850_000, patrimonio 3_100_000
      expect(preview.after).toEqual({
        liquidityCents: 250_000,
        portfolioCents: 2_850_000,
        netWorthCents: 3_100_000,
      });
      expect(preview.netWorthDeltaCents).toBe(700_000);
      expect(preview.netWorthDeltaRatio).toBeCloseTo(700_000 / 2_400_000, 10);
      expect(preview.monthlySavingsCents).toBe(350_000);
      expect(preview.savingsRateRatio).toBe(0.875);

      expect(preview.anomalies).toHaveLength(2);
      expect(preview.anomalies.map((a) => a.code)).toEqual([
        "ACCOUNT_BALANCE_ANOMALY",
        "VEHICLE_VALUATION_ANOMALY",
      ]);
      expect(preview.anomalies[0]?.entityId).toBe(account.id);
      expect(preview.anomalies[1]?.entityId).toBe(fundAnomaly.id);

      // Verificación estricta de solo lectura: cero filas creadas en BD
      expect(
        await container.repositories.monthlyFlows.findAll(USER_A),
      ).toHaveLength(0);
      expect(
        await container.repositories.valuations.findAll(USER_A),
      ).toHaveLength(0);
    });

    it("respeta configuración personalizada en app_settings (umbral y desactivación)", async () => {
      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "Fondo Tech",
        isinOrTicker: null,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-10",
      });

      // Umbral al 10%: variación +12% dispara alerta
      await container.repositories.appSettings.upsert(USER_A, {
        userId: USER_A,
        currency: "EUR",
        anomalyThresholdPct: 10,
        anomalyAlertsEnabled: true,
        lastBackupAt: null,
        updatedAt: clock.nowIso(),
      });

      const withThreshold10 =
        await container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [],
          valuations: [
            { vehicleId: vehicle.id, totalValueCents: 1_120_000 },
          ],
        });
      expect(withThreshold10.anomalies).toHaveLength(1);
      expect(withThreshold10.anomalies[0]?.thresholdPct).toBe(10);

      // Alertas desactivadas: incluso +200% devuelve []
      await container.repositories.appSettings.upsert(USER_A, {
        userId: USER_A,
        currency: "EUR",
        anomalyThresholdPct: 10,
        anomalyAlertsEnabled: false,
        lastBackupAt: null,
        updatedAt: clock.nowIso(),
      });

      const disabled = await container.useCases.monthlyClose.preview.execute(
        USER_A,
        {
          yearMonth: "2026-11",
          flows: [],
          valuations: [
            { vehicleId: vehicle.id, totalValueCents: 3_000_000 },
          ],
        },
      );
      expect(disabled.anomalies).toEqual([]);
    });

    it("lanza NotFoundError para cuentas/vehículos ajenos y ValidationError si yearMonth < startMonth o hay IDs duplicados", async () => {
      const ownAccount = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Propia",
          institution: "BBVA",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-11",
        },
      );
      const foreignAccount = await container.useCases.accounts.create.execute(
        USER_B,
        {
          name: "Ajena",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-10",
        },
      );

      await expect(
        container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: foreignAccount.id,
              incomeCents: 0,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-10",
          flows: [
            {
              accountId: ownAccount.id,
              incomeCents: 0,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: ownAccount.id,
              incomeCents: 10_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
            {
              accountId: ownAccount.id,
              incomeCents: 20_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // Rechaza con ConflictError vehículos archivados y cuentas archivadas antes de targetMonth
      const archivedVehicle = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo Archivado",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-09",
        },
      );
      const archivedAccount = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Archivada",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 0,
          startMonth: "2026-09",
        },
      );
      clock.setIso("2026-09-25T10:00:00.000Z");
      await container.useCases.vehicles.archive.execute(
        USER_A,
        archivedVehicle.id,
      );
      await container.useCases.accounts.archive.execute(
        USER_A,
        archivedAccount.id,
      );
      clock.setIso("2026-11-15T10:00:00.000Z");

      await expect(
        container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [],
          valuations: [
            {
              vehicleId: archivedVehicle.id,
              totalValueCents: 100_000,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        container.useCases.monthlyClose.preview.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: archivedAccount.id,
              incomeCents: 50_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe("SaveMonthlyCloseDraftUseCase", () => {
    it("guarda flujos abiertos (isClosed=false), preserva isClosed=true en meses cerrados y sincroniza vehicles solo si es el mes más reciente", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Principal",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      });
      const vehicle = await container.useCases.vehicles.create.execute(USER_A, {
        name: "MSCI World",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-09",
      });

      // Guardar borrador para 2026-11 -> isClosed = false y sincroniza infoUnits en vehicle
      const savedNov = await container.useCases.monthlyClose.saveDraft.execute(
        USER_A,
        {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: account.id,
              incomeCents: 250_000,
              expenseCents: 120_000,
              adjustmentCents: 500,
            },
          ],
          valuations: [
            {
              vehicleId: vehicle.id,
              totalValueCents: 620_000,
              infoUnits: "50.25",
              infoUnitPriceCents: 12_338,
            },
          ],
        },
      );

      expect(savedNov).toEqual({
        yearMonth: "2026-11",
        savedFlowsCount: 1,
        savedValuationsCount: 1,
      });

      const novFlow =
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          account.id,
          "2026-11",
        );
      expect(novFlow?.isClosed).toBe(false);
      expect(novFlow?.incomeCents).toBe(250_000);

      const syncedVehicle = await container.repositories.vehicles.findById(
        USER_A,
        vehicle.id,
      );
      expect(syncedVehicle?.infoUnits).toBe("50.25");
      expect(syncedVehicle?.infoUnitPriceCents).toBe(12_338);

      // Marcamos 2026-10 como cerrado y re-guardamos borrador en 2026-10:
      // debe preservar isClosed=true y NO sobrescribir vehicles.infoUnits (2026-11 es más reciente)
      await container.repositories.monthlyFlows.upsert(
        USER_A,
        createMonthlyFlow({
          id: crypto.randomUUID(),
          userId: USER_A,
          accountId: account.id,
          yearMonth: "2026-10",
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
          isClosed: true,
          nowIso: clock.nowIso(),
        }),
      );

      await container.useCases.monthlyClose.saveDraft.execute(USER_A, {
        yearMonth: "2026-10",
        flows: [
          {
            accountId: account.id,
            incomeCents: 210_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: vehicle.id,
            totalValueCents: 550_000,
            infoUnits: "45.0",
            infoUnitPriceCents: 12_222,
          },
        ],
      });

      const octFlow =
        await container.repositories.monthlyFlows.findByAccountAndMonth(
          USER_A,
          account.id,
          "2026-10",
        );
      expect(octFlow?.isClosed).toBe(true);
      expect(octFlow?.incomeCents).toBe(210_000);

      const vehicleAfterRetroactive =
        await container.repositories.vehicles.findById(USER_A, vehicle.id);
      expect(vehicleAfterRetroactive?.infoUnits).toBe("50.25");
      expect(vehicleAfterRetroactive?.infoUnitPriceCents).toBe(12_338);
    });

    it("revierte atómicamente si falla una entidad en el lote", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Principal",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      });

      await expect(
        container.useCases.monthlyClose.saveDraft.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: account.id,
              incomeCents: 200_000,
              expenseCents: 100_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: "99999999-9999-4999-8999-999999999999",
              totalValueCents: 500_000,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(
        await container.repositories.monthlyFlows.findAll(USER_A),
      ).toHaveLength(0);
    });

    it("lanza ConflictError ante vehículo archivado o cuenta archivada antes de targetMonth (protección Zero-Balance Gate)", async () => {
      const archivedVehicle = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo Archivado",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 0,
          startMonth: "2026-09",
        },
      );
      const archivedAccount = await container.useCases.accounts.create.execute(
        USER_A,
        {
          name: "Cuenta Archivada",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 0,
          startMonth: "2026-09",
        },
      );
      clock.setIso("2026-09-25T10:00:00.000Z");
      await container.useCases.vehicles.archive.execute(
        USER_A,
        archivedVehicle.id,
      );
      await container.useCases.accounts.archive.execute(
        USER_A,
        archivedAccount.id,
      );
      clock.setIso("2026-11-15T10:00:00.000Z");

      await expect(
        container.useCases.monthlyClose.saveDraft.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [],
          valuations: [
            {
              vehicleId: archivedVehicle.id,
              totalValueCents: 250_000,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        container.useCases.monthlyClose.saveDraft.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: archivedAccount.id,
              incomeCents: 100_000,
              expenseCents: 0,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(
        await container.repositories.valuations.findAll(USER_A),
      ).toHaveLength(0);
      expect(
        await container.repositories.monthlyFlows.findAll(USER_A),
      ).toHaveLength(0);
    });

    it("ROLLBACK REAL: si falla al guardar una valoración tras haber escrito flujos en la transacción, revierte 100% en SQLite", async () => {
      const account = await container.useCases.accounts.create.execute(USER_A, {
        name: "Cuenta Rollback Draft",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-10",
      });
      const vehicle1 = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo 1",
          type: "fund",
          institution: "MyInvestor",
          initialValueCents: 500_000,
          startMonth: "2026-10",
          infoUnits: "50",
          infoUnitPriceCents: 10_000,
        },
      );
      const vehicle2 = await container.useCases.vehicles.create.execute(
        USER_A,
        {
          name: "Fondo 2",
          type: "etf",
          institution: "DEGIRO",
          initialValueCents: 300_000,
          startMonth: "2026-10",
        },
      );

      let flowsWritten = 0;
      let valAttempts = 0;

      const failingUow =
        new DrizzleUnitOfWork<SaveMonthlyCloseDraftRepositories>(
          container.db,
          (tx) => {
            const flowRepo = new DrizzleMonthlyFlowRepository(tx);
            const valRepo = new DrizzleValuationRepository(tx);
            return {
              accounts: new DrizzleAccountRepository(tx),
              monthlyFlows: {
                findByAccountAndMonth: (uid, accId, ym) =>
                  flowRepo.findByAccountAndMonth(uid, accId, ym),
                upsert: async (uid, flow) => {
                  await flowRepo.upsert(uid, flow);
                  flowsWritten += 1;
                },
              },
              vehicles: new DrizzleVehicleRepository(tx),
              valuations: {
                findByVehicleAndMonth: (uid, vid, ym) =>
                  valRepo.findByVehicleAndMonth(uid, vid, ym),
                findLatestByVehicle: (uid, vid) =>
                  valRepo.findLatestByVehicle(uid, vid),
                upsert: async (uid, valuation) => {
                  valAttempts += 1;
                  if (valAttempts === 2) {
                    throw new Error("Fallo real a mitad de SaveMonthlyCloseDraft");
                  }
                  await valRepo.upsert(uid, valuation);
                },
              },
            };
          },
        );

      const useCase = new SaveMonthlyCloseDraftUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_A, {
          yearMonth: "2026-11",
          flows: [
            {
              accountId: account.id,
              incomeCents: 250_000,
              expenseCents: 100_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [
            {
              vehicleId: vehicle1.id,
              totalValueCents: 550_000,
              infoUnits: "50",
              infoUnitPriceCents: 11_000,
            },
            {
              vehicleId: vehicle2.id,
              totalValueCents: 320_000,
            },
          ],
        }),
      ).rejects.toThrow("Fallo real a mitad de SaveMonthlyCloseDraft");

      expect(flowsWritten).toBe(1);
      expect(valAttempts).toBe(2);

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

      const v1After = await container.repositories.vehicles.findById(
        USER_A,
        vehicle1.id,
      );
      expect(v1After?.infoUnitPriceCents).toBe(10_000);
    });
  });
});
