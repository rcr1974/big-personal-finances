import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import type { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import type { AppContainer } from "@/infrastructure/di/container";
import type {
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
  BackupFileV7Dto,
} from "@/shared/contracts/backup.contract";

export const USER_A = "user-s36-backup-a";
export const USER_B = "user-s36-backup-b";

export async function seedExistingUserData(
  container: AppContainer,
  userId: string,
): Promise<{
  accountIds: [string, string];
  vehicleIds: [string, string];
  goalId: string;
  transactionId: string;
  instrumentId: string;
  watchlistInstrumentId: string;
  stressAssumptionId: string;
  stressCustomCrisisId: string;
}> {
  const acc1 = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta 1 ${userId}`,
    institution: "BBVA",
    type: "checking",
    initialBalanceCents: 300_000,
    startMonth: "2026-09",
    bucketKey: "safety_liquidity",
    kidRiskLevel: 0,
  });
  const acc2 = await container.useCases.accounts.create.execute(userId, {
    name: `Cuenta 2 ${userId}`,
    institution: "ING",
    type: "savings",
    initialBalanceCents: 700_000,
    startMonth: "2026-09",
  });
  const veh1 = await container.useCases.vehicles.create.execute(userId, {
    name: `Fondo 1 ${userId}`,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 500_000,
    startMonth: "2026-09",
  });
  const veh2 = await container.useCases.vehicles.create.execute(userId, {
    name: `ETF 2 ${userId}`,
    type: "etf",
    institution: "DEGIRO",
    initialValueCents: 250_000,
    startMonth: "2026-09",
  });

  await container.useCases.monthlyFlows.upsert.execute(
    userId,
    acc1.id,
    "2026-10",
    {
      incomeCents: 220_000,
      expenseCents: 110_000,
      adjustmentCents: 0,
    },
  );
  await container.useCases.valuations.upsert.execute(
    userId,
    veh1.id,
    "2026-10",
    {
      totalValueCents: 550_000,
    },
  );
  const tx = await container.useCases.transactions.record.execute(userId, {
    date: "2026-10-15",
    type: "buy",
    sourceAccountId: acc1.id,
    targetVehicleId: veh1.id,
    amountCents: 40_000,
  });
  const goal = await container.useCases.goals.create.execute(userId, {
    year: 2026,
    name: `Meta Original ${userId}`,
    type: "annual_savings",
    scope: "accounts",
    scopeIds: [acc1.id],
    targetCents: 1_200_000,
  });
  const instrument = await container.useCases.instruments.create.execute(
    userId,
    {
      name: `Instrumento Original ${userId}`,
      isinOrTicker: "ORIG01",
      type: "etf",
      linkedVehicleId: veh1.id,
    },
  );
  await container.useCases.instruments.upsertAnnualReturns.execute(
    userId,
    instrument.id,
    {
      entries: [{ year: 2024, returnBps: 1825 }],
      deletions: [],
    },
  );
  await container.useCases.instruments.upsertMonthlyReturns.execute(
    userId,
    instrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "120.500", returnBps: 340 },
      ],
      deletions: [],
    },
  );
  const wlInstrument = await container.useCases.watchlist.create.execute(
    userId,
    {
      name: `Watchlist Original ${userId}`,
      isin: "LU0000000099",
      type: "fund",
      assetManager: "Gestora Original",
      terBps: 50,
      links: [
        {
          provider: "morningstar",
          label: "Ficha Original",
          url: "https://www.morningstar.es/orig",
        },
      ],
      tags: ["OriginalTag"],
    },
  );
  await container.useCases.watchlist.upsertAnnualReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [{ year: 2024, returnBps: 1500 }],
      deletions: [],
    },
  );
  await container.useCases.watchlist.upsertMonthlyReturns.execute(
    userId,
    wlInstrument.id,
    {
      entries: [
        { yearMonth: "2025-01", closePrice: "115.200", returnBps: 250 },
      ],
      deletions: [],
    },
  );
  await container.repositories.appSettings.upsert(userId, {
    userId,
    currency: "EUR",
    anomalyThresholdPct: 42,
    anomalyAlertsEnabled: false,
    lastBackupAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });
  await container.useCases.buckets.updateTargets.execute(userId, {
    targets: [
      { bucketKey: "safety_liquidity", targetBps: 2000, toleranceBps: 400 },
      { bucketKey: "defensive_income", targetBps: 3000, toleranceBps: 400 },
      { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 400 },
      {
        bucketKey: "alternatives_illiquid",
        targetBps: 1000,
        toleranceBps: 400,
      },
    ],
  });

  const stressAssumption =
    await container.useCases.stressTest.upsertAssumption.execute(
      userId,
      veh1.id,
      {
        mode: "manual",
        proxyKey: "equity_global_eur",
        manualSensitivityBps: 11500,
        manualCrisisShockBps: -3800,
        notes: `Supuesto Original ${userId}`,
      },
    );
  const stressCustomCrisis =
    await container.useCases.stressTest.createCustomCrisis.execute(userId, {
      name: `Crisis Original ${userId}`,
      peakMonth: "2011-04",
      troughMonth: "2011-09",
      recoveryMonths: 15,
      msciWorldDrawdownBps: -1850,
      balanced6040DrawdownBps: -980,
      bondEurDrawdownBps: 150,
      cashEurDrawdownBps: 40,
      goldEurDrawdownBps: 1350,
      alternativesDrawdownBps: -1100,
      description: `Descripción Original ${userId}`,
    });

  return {
    accountIds: [acc1.id, acc2.id],
    vehicleIds: [veh1.id, veh2.id],
    goalId: goal.id,
    transactionId: tx.id,
    instrumentId: instrument.id,
    watchlistInstrumentId: wlInstrument.id,
    stressAssumptionId: stressAssumption.id,
    stressCustomCrisisId: stressCustomCrisis.id,
  };
}

export function buildPortableBackupV1(
  clock: FakeClock,
  seedKey: string,
): BackupFileV1Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 1,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
    },
  };
}

export function buildPortableBackupV2(
  clock: FakeClock,
  seedKey: string,
): BackupFileV2Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 2,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
      analysisInstruments: demo.analysisInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentAnnualReturns: demo.instrumentAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentMonthlyReturns: demo.instrumentMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}

export function buildPortableBackupV3(
  clock: FakeClock,
  seedKey: string,
): BackupFileV3Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 3,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(
        ({ userId: _userId, bucketKey: _bk, kidRiskLevel: _kid, ...rest }) =>
          rest,
      ),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
      analysisInstruments: demo.analysisInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentAnnualReturns: demo.instrumentAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentMonthlyReturns: demo.instrumentMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistInstruments: demo.watchlistInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistLinks: demo.watchlistLinks.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistTags: demo.watchlistTags.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistAnnualReturns: demo.watchlistAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistMonthlyReturns: demo.watchlistMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}

export function buildPortableBackupV4(
  clock: FakeClock,
  seedKey: string,
): BackupFileV4Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 4,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(({ userId: _userId, ...rest }) => rest),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(
        ({ userId: _userId, yahooTicker: _yt, ...rest }) => rest,
      ),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
      analysisInstruments: demo.analysisInstruments.map(
        ({ userId: _userId, yahooTicker: _yt, ...rest }) => rest,
      ),
      instrumentAnnualReturns: demo.instrumentAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentMonthlyReturns: demo.instrumentMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistInstruments: demo.watchlistInstruments.map(
        ({ userId: _userId, yahooTicker: _yt, ...rest }) => rest,
      ),
      watchlistLinks: demo.watchlistLinks.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistTags: demo.watchlistTags.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistAnnualReturns: demo.watchlistAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistMonthlyReturns: demo.watchlistMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      bucketTargets: demo.bucketTargets.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}

export function buildPortableBackupV5(
  clock: FakeClock,
  seedKey: string,
): BackupFileV5Dto {
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 5,
    exportedAt: clock.nowIso(),
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 30,
        anomalyAlertsEnabled: true,
      },
      accounts: demo.accounts.map(({ userId: _userId, ...rest }) => rest),
      monthlyFlows: demo.monthlyFlows.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      vehicles: demo.vehicles.map(({ userId: _userId, ...rest }) => rest),
      valuations: demo.valuations.map(({ userId: _userId, ...rest }) => rest),
      transactions: demo.transactions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      goals: demo.goals.map(({ userId: _userId, ...rest }) => ({
        ...rest,
        scopeIds: [...rest.scopeIds],
      })),
      analysisInstruments: demo.analysisInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentAnnualReturns: demo.instrumentAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentMonthlyReturns: demo.instrumentMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistInstruments: demo.watchlistInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistLinks: demo.watchlistLinks.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistTags: demo.watchlistTags.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistAnnualReturns: demo.watchlistAnnualReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      watchlistMonthlyReturns: demo.watchlistMonthlyReturns.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      bucketTargets: demo.bucketTargets.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}

export function buildPortableBackupV7(
  clock: FakeClock,
  seedKey: string,
): BackupFileV7Dto {
  const v5 = buildPortableBackupV5(clock, seedKey);
  const demo = DemoDataBuilder.build(seedKey, clock);
  return {
    schemaVersion: 7,
    exportedAt: v5.exportedAt,
    appVersion: v5.appVersion,
    data: {
      ...v5.data,
      watchlistInstruments: demo.watchlistInstruments.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      instrumentXraySnapshots: demo.instrumentXraySnapshots
        .filter(
          (
            snap,
          ): snap is typeof snap & {
            readonly scope: "analysis" | "watchlist";
            readonly yahooTicker: string;
            readonly fetchedAt: string;
          } =>
            snap.scope !== "vehicle" &&
            snap.yahooTicker !== null &&
            snap.fetchedAt !== null,
        )
        .map(
          ({
            userId: _userId,
            vehicleId: _vehicleId,
            assetAllocationSource: _aas,
            sectorWeightsSource: _sws,
            ...rest
          }) => ({
            ...rest,
            topHoldings: rest.topHoldings.map(({ symbol, name, weightBps }) => ({
              symbol,
              name,
              weightBps,
            })),
            sectorWeights: [...rest.sectorWeights],
          }),
        ),
      instrumentDividendSnapshots: demo.instrumentDividendSnapshots.map(
        ({ userId: _userId, ...rest }) => ({
          ...rest,
          dividends: [...rest.dividends],
          splits: [...rest.splits],
        }),
      ),
      stressTestAssumptions: demo.stressTestAssumptions.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
      stressTestCustomCrises: demo.stressTestCustomCrises.map(
        ({ userId: _userId, ...rest }) => rest,
      ),
    },
  };
}
