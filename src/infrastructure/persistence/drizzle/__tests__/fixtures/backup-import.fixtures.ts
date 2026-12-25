import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import type { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import type { AppContainer } from "@/infrastructure/di/container";
import type {
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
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

  return {
    accountIds: [acc1.id, acc2.id],
    vehicleIds: [veh1.id, veh2.id],
    goalId: goal.id,
    transactionId: tx.id,
    instrumentId: instrument.id,
    watchlistInstrumentId: wlInstrument.id,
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
