import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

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
  });
});
