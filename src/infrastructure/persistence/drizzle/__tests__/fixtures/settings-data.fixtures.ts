import type { AppContainer } from "@/infrastructure/di/container";

export const USER_A = "user-s30-data-a";
export const USER_B = "user-s30-data-b";

export async function seedCustomUserData(
  container: AppContainer,
  userId: string,
): Promise<{
  accountId: string;
  vehicleId: string;
  goalId: string;
  transactionId: string;
  instrumentId: string;
  watchlistInstrumentId: string;
  stressAssumptionId: string;
  stressCustomCrisisId: string;
}> {
  const account = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta Custom ${userId}`,
    institution: "ING",
    type: "checking",
    initialBalanceCents: 300_000,
    startMonth: "2026-09",
  });
  const vehicle = await container.useCases.vehicles.create.execute(userId, {
    name: `Fondo Custom ${userId}`,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 500_000,
    startMonth: "2026-09",
  });
  await container.useCases.monthlyFlows.upsert.execute(
    userId,
    account.id,
    "2026-10",
    {
      incomeCents: 200_000,
      expenseCents: 100_000,
      adjustmentCents: 0,
    },
  );
  await container.useCases.valuations.upsert.execute(
    userId,
    vehicle.id,
    "2026-10",
    {
      totalValueCents: 540_000,
    },
  );
  const tx = await container.useCases.transactions.record.execute(userId, {
    date: "2026-10-15",
    type: "buy",
    sourceAccountId: account.id,
    targetVehicleId: vehicle.id,
    amountCents: 40_000,
  });
  const goal = await container.useCases.goals.create.execute(userId, {
    year: 2026,
    name: `Meta Custom ${userId}`,
    type: "annual_savings",
    scope: "global",
    targetCents: 1_000_000,
  });
  const instrument = await container.useCases.instruments.create.execute(
    userId,
    {
      name: `Instrumento Custom ${userId}`,
      isinOrTicker: "CUSTOM01",
      type: "fund",
      linkedVehicleId: vehicle.id,
    },
  );
  await container.useCases.instruments.upsertAnnualReturns.execute(
    userId,
    instrument.id,
    {
      entries: [{ year: 2024, returnBps: 1450 }],
      deletions: [],
    },
  );
  await container.useCases.instruments.upsertMonthlyReturns.execute(
    userId,
    instrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "100.250", returnBps: 210 },
      ],
      deletions: [],
    },
  );
  const wlInstrument = await container.useCases.watchlist.create.execute(
    userId,
    {
      name: `Watchlist Custom ${userId}`,
      isin: "LU0000000001",
      type: "fund",
      assetManager: "Gestora Custom",
      terBps: 45,
      links: [
        {
          provider: "morningstar",
          label: "Ficha Custom",
          url: "https://www.morningstar.es/custom",
        },
      ],
      tags: ["CustomTag"],
    },
  );
  await container.useCases.watchlist.upsertAnnualReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [{ year: 2024, returnBps: 1230 }],
      deletions: [],
    },
  );
  await container.useCases.watchlist.upsertMonthlyReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "99.500", returnBps: 180 },
      ],
      deletions: [],
    },
  );
  await container.repositories.appSettings.upsert(userId, {
    userId,
    currency: "EUR",
    anomalyThresholdPct: 40,
    anomalyAlertsEnabled: false,
    lastBackupAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });
  await container.useCases.buckets.updateTargets.execute(userId, {
    targets: [
      { bucketKey: "safety_liquidity", targetBps: 2500, toleranceBps: 500 },
      { bucketKey: "defensive_income", targetBps: 2500, toleranceBps: 500 },
      { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
      {
        bucketKey: "alternatives_illiquid",
        targetBps: 1000,
        toleranceBps: 500,
      },
    ],
  });

  const stressAssumption =
    await container.useCases.stressTest.upsertAssumption.execute(
      userId,
      vehicle.id,
      {
        mode: "proxy",
        proxyKey: "mixed_balanced_eur",
        notes: `Supuesto Custom ${userId}`,
      },
    );
  const stressCustomCrisis =
    await container.useCases.stressTest.createCustomCrisis.execute(userId, {
      name: `Crisis Custom ${userId}`,
      peakMonth: "2011-05",
      troughMonth: "2011-09",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1720,
      balanced6040DrawdownBps: -910,
      bondEurDrawdownBps: 120,
      cashEurDrawdownBps: 20,
      goldEurDrawdownBps: 1180,
      alternativesDrawdownBps: -950,
      description: `Crisis personalizada previa ${userId}`,
    });

  return {
    accountId: account.id,
    vehicleId: vehicle.id,
    goalId: goal.id,
    transactionId: tx.id,
    instrumentId: instrument.id,
    watchlistInstrumentId: wlInstrument.id,
    stressAssumptionId: stressAssumption.id,
    stressCustomCrisisId: stressCustomCrisis.id,
  };
}
