import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";

const USER_A = "user-a";
const USER_B = "user-b";

describe("PreviewMonthlyCloseUseCase sobre SQLite :memory:", () => {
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
