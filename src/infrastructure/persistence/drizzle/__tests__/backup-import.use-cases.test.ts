import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ImportBackupJsonUseCase,
  type ImportBackupRepositories,
} from "@/application/use-cases/backup";
import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { DemoDataBuilder } from "@/domain/services/DemoDataBuilder";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type {
  BackupFileV1Dto,
  BackupFileV2Dto,
  BackupFileV3Dto,
  BackupFileV4Dto,
  BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";

const USER_A = "user-s36-backup-a";
const USER_B = "user-s36-backup-b";

async function seedExistingUserData(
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

function buildPortableBackupV1(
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

function buildPortableBackupV2(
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

function buildPortableBackupV3(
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

function buildPortableBackupV4(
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

function buildPortableBackupV5(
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

describe("PreviewBackupImport e ImportBackupJson (v1/v2/v3 retrocompatibles y v4) sobre SQLite :memory: (S39)", () => {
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

  it("PreviewBackupImport valida v1, v2, v3 y v4 devolviendo los 15 conteos entrantes vs actuales sin escribir en SQLite", async () => {
    await seedExistingUserData(container, USER_A);

    const expectedCurrentCounts = {
      accounts: 2,
      monthlyFlows: 1,
      vehicles: 2,
      valuations: 1,
      transactions: 1,
      goals: 1,
      analysisInstruments: 1,
      instrumentAnnualReturns: 1,
      instrumentMonthlyReturns: 1,
      watchlistInstruments: 1,
      watchlistLinks: 1,
      watchlistTags: 1,
      watchlistAnnualReturns: 1,
      watchlistMonthlyReturns: 1,
      bucketTargets: 4,
    };

    const previewV1 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV1(clock, "incoming-preview-v1"),
    );

    expect(previewV1).toEqual({
      isValid: true,
      schemaVersion: 1,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 0,
        instrumentAnnualReturns: 0,
        instrumentMonthlyReturns: 0,
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV2 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV2(clock, "incoming-preview-v2"),
    );

    expect(previewV2).toEqual({
      isValid: true,
      schemaVersion: 2,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV3 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV3(clock, "incoming-preview-v3"),
    );

    expect(previewV3).toEqual({
      isValid: true,
      schemaVersion: 3,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 0,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV4 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV4(clock, "incoming-preview-v4"),
    );

    expect(previewV4).toEqual({
      isValid: true,
      schemaVersion: 4,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    const previewV5 = await container.useCases.backup.previewImport.execute(
      USER_A,
      buildPortableBackupV5(clock, "incoming-preview-v5"),
    );

    expect(previewV5).toEqual({
      isValid: true,
      schemaVersion: 5,
      exportedAt: "2026-11-15T10:00:00.000Z",
      incomingCounts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
      },
      currentCounts: expectedCurrentCounts,
      errors: [],
    });

    // Cero escrituras en SQLite
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      4,
    );
  });

  it("PreviewBackupImport rechaza schemaVersion=6, payloads corruptos, FKs rotas e infracciones OWASP en v3/v4/v5 sin tocar BD", async () => {
    await seedExistingUserData(container, USER_A);
    const validV4 = buildPortableBackupV4(clock, "invalid-preview-v4");

    // 1. schemaVersion: 6
    const badVersion = await container.useCases.backup.previewImport.execute(
      USER_A,
      { ...validV4, schemaVersion: 6 },
    );
    expect(badVersion.isValid).toBe(false);
    expect(badVersion.schemaVersion).toBe(6);
    expect(badVersion.incomingCounts).toBeNull();
    expect(badVersion.currentCounts.watchlistInstruments).toBe(1);
    expect(badVersion.currentCounts.bucketTargets).toBe(4);
    expect(badVersion.errors.length).toBeGreaterThan(0);

    // 2. Payload corrupto
    const corrupt = await container.useCases.backup.previewImport.execute(
      USER_A,
      "no-es-un-backup",
    );
    expect(corrupt.isValid).toBe(false);
    expect(corrupt.schemaVersion).toBeNull();
    expect(corrupt.exportedAt).toBeNull();
    expect(corrupt.incomingCounts).toBeNull();

    // 3. URL no-https en watchlistLinks (OWASP)
    const firstLink = validV4.data.watchlistLinks[0];
    if (!firstLink) {
      return;
    }
    const unsafeUrlPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistLinks: [{ ...firstLink, url: "http://inseguro.example.com" }],
        },
      });
    expect(unsafeUrlPreview.isValid).toBe(false);
    expect(unsafeUrlPreview.errors.length).toBeGreaterThan(0);

    // 4. benchmarkInstrumentId apuntando a no-índice
    const wlFund = validV4.data.watchlistInstruments.find(
      (i) => i.type === "fund",
    );
    const wlEtf = validV4.data.watchlistInstruments.find(
      (i) => i.type === "etf",
    );
    if (!wlFund || !wlEtf) {
      return;
    }
    const badBenchmarkPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistInstruments: validV4.data.watchlistInstruments.map((i) =>
            i.id === wlEtf.id
              ? { ...i, benchmarkInstrumentId: wlFund.id }
              : i,
          ),
        },
      });
    expect(badBenchmarkPreview.isValid).toBe(false);
    expect(
      badBenchmarkPreview.errors.some((e) => e.includes("índice")),
    ).toBe(true);

    // 5. Invariante mensual Watchlist roto (closePrice: null && returnBps: null)
    const firstMonthly = validV4.data.watchlistMonthlyReturns[0];
    if (!firstMonthly) {
      return;
    }
    const brokenMonthlyInvariant =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, closePrice: null, returnBps: null },
          ],
        },
      });
    expect(brokenMonthlyInvariant.isValid).toBe(false);
    expect(brokenMonthlyInvariant.errors.length).toBeGreaterThan(0);

    // 6. bucketTargets suma != 10000 en v4
    const badBucketTargetsPreview =
      await container.useCases.backup.previewImport.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          bucketTargets: validV4.data.bucketTargets.map((t, idx) =>
            idx === 0 ? { ...t, targetBps: 2000 } : t,
          ),
        },
      });
    expect(badBucketTargetsPreview.isValid).toBe(false);
    expect(
      badBucketTargetsPreview.errors.some((e) => e.includes("10000")),
    ).toBe(true);

    // BD intacta
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
  });

  it("ImportBackupJson retrocompatible v1 reemplaza patrimonio, limpia Análisis y Watchlist y asegura MSCI World (2001-2025) en ambos aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV1 = buildPortableBackupV1(clock, "import-v1-compat");

    clock.setIso("2026-11-19T10:00:00.000Z");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV1,
    );

    expect(result).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 0,
        instrumentAnnualReturns: 0,
        instrumentMonthlyReturns: 0,
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
      },
    });

    // Patrimonio reemplazado con bucketKey/kidRiskLevel a null y bucket_targets vacío
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(3);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(4);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    const accountsAfterV1 = await container.repositories.accounts.findAll(
      USER_A,
      { includeArchived: true },
    );
    expect(
      accountsAfterV1.every(
        (a) => a.bucketKey === null && a.kidRiskLevel === null,
      ),
    ).toBe(true);

    // Análisis limpiado y re-sembrado únicamente con MSCI World (2001-2025)
    const instrumentsA =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(instrumentsA).toHaveLength(1);
    expect(instrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(instrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.instrumentAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // Watchlist limpiada y re-sembrada únicamente con MSCI World (2001-2025)
    const wlInstrumentsA =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(wlInstrumentsA).toHaveLength(1);
    expect(wlInstrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(wlInstrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // USER_B 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_B),
    ).toBe(1);
  });

  it("ImportBackupJson retrocompatible v2 reemplaza patrimonio y Análisis, limpia Watchlist y asegura MSCI World (2001-2025) en Watchlist aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV2 = buildPortableBackupV2(clock, "import-v2-compat");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV2,
    );

    expect(result).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 0,
        watchlistLinks: 0,
        watchlistTags: 0,
        watchlistAnnualReturns: 0,
        watchlistMonthlyReturns: 0,
        bucketTargets: 0,
      },
    });

    // Análisis restaurado del v2 y bucket_targets limpio
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(4);
    expect(
      await container.repositories.instrumentMonthlyReturns.countByUser(USER_A),
    ).toBe(33);

    // Watchlist limpiada y re-sembrada únicamente con MSCI World (2001-2025)
    const wlInstrumentsA =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(wlInstrumentsA).toHaveLength(1);
    expect(wlInstrumentsA[0]?.benchmarkKey).toBe(MSCI_WORLD_BENCHMARK_KEY);
    expect(wlInstrumentsA[0]?.isBenchmark).toBe(true);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(25);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(0);

    // USER_B intacto
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );
  });

  it("ImportBackupJson retrocompatible v3 deja bucketKey/kidRiskLevel a null y limpia bucket_targets aislando USER_B", async () => {
    await seedExistingUserData(container, USER_A);
    await seedExistingUserData(container, USER_B);

    const backupV3 = buildPortableBackupV3(clock, "import-v3-compat");
    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupV3,
    );

    expect(result.imported).toBe(true);
    expect(result.counts.bucketTargets).toBe(0);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );
    const accountsA = await container.repositories.accounts.findAll(USER_A, {
      includeArchived: true,
    });
    const vehiclesA = await container.repositories.vehicles.findAll(USER_A, {
      includeArchived: true,
    });
    expect(
      accountsA.every((a) => a.bucketKey === null && a.kidRiskLevel === null),
    ).toBe(true);
    expect(
      vehiclesA.every((v) => v.bucketKey === null && v.kidRiskLevel === null),
    ).toBe(true);

    // GetBucketsOverview aplica defaults deterministas
    const overviewA =
      await container.useCases.buckets.getOverview.execute(USER_A);
    expect(overviewA.hasCustomTargets).toBe(false);
    expect(overviewA.unassigned.assetsCount).toBe(7);

    // USER_B mantiene sus bucketTargets
    expect(await container.repositories.bucketTargets.countByUser(USER_B)).toBe(
      4,
    );
  });

  it("Round-trip completo v4 (incluyendo orden inverso de auto-FK benchmarkInstrumentId): LoadDemoData -> ExportBackupJson v4 -> ResetAppData -> ImportBackupJson produce Dashboard, Cubos, Análisis y Watchlist idénticos", async () => {
    await seedExistingUserData(container, USER_B);
    await container.useCases.settings.loadDemoData.execute(USER_A);
    await container.useCases.settings.update.execute(USER_A, {
      anomalyThresholdPct: 35,
      anomalyAlertsEnabled: false,
    });

    const dashboardBefore =
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      });
    const bucketsBefore =
      await container.useCases.buckets.getOverview.execute(USER_A);
    const comparisonBefore =
      await container.useCases.instruments.getComparison.execute(USER_A, {});
    const wlComparisonBefore =
      await container.useCases.watchlist.getComparison.execute(USER_A, {});
    const demoEtf = comparisonBefore.rows.find(
      (r) => r.instrument.type === "etf",
    );
    const demoWlEtf = wlComparisonBefore.rows.find(
      (r) => r.instrument.type === "etf",
    );
    expect(demoEtf).toBeDefined();
    expect(demoWlEtf).toBeDefined();
    if (!demoEtf || !demoWlEtf) {
      return;
    }
    const detailBefore = await container.useCases.instruments.getDetail.execute(
      USER_A,
      demoEtf.instrument.id,
      { year: 2026 },
    );
    const wlDetailBefore = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      demoWlEtf.instrument.id,
      { year: 2026 },
    );

    clock.setIso("2026-11-18T12:00:00.000Z");
    const exportedBackup =
      await container.useCases.backup.exportJson.execute(USER_A);
    expect(exportedBackup.schemaVersion).toBe(5);
    expect(exportedBackup.data.bucketTargets).toHaveLength(4);
    expect(
      exportedBackup.data.vehicles.some((v) => v.yahooTicker === "0P00000RQC.F"),
    ).toBe(true);

    // Invertir watchlistInstruments para probar que ImportBackupJson ordena topológicamente la auto-FK benchmarkInstrumentId
    const reversedWatchlistBackup: BackupFileV5Dto = {
      ...exportedBackup,
      data: {
        ...exportedBackup.data,
        watchlistInstruments: [
          ...exportedBackup.data.watchlistInstruments,
        ].reverse(),
      },
    };

    await container.useCases.settings.resetAppData.execute(USER_A);
    expect(
      (
        await container.useCases.dashboard.getSnapshot.execute(USER_A, {
          range: "6m",
        })
      ).hasData,
    ).toBe(false);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(await container.repositories.bucketTargets.countByUser(USER_A)).toBe(
      0,
    );

    clock.setIso("2026-11-19T09:30:00.000Z");
    const importResult = await container.useCases.backup.importJson.execute(
      USER_A,
      reversedWatchlistBackup,
    );

    expect(importResult).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
      },
    });

    // Dashboard, Cubos, Análisis y Watchlist idénticos tras roundtrip
    expect(
      await container.useCases.dashboard.getSnapshot.execute(USER_A, {
        range: "6m",
      }),
    ).toEqual(dashboardBefore);
    expect(
      await container.useCases.buckets.getOverview.execute(USER_A),
    ).toEqual(bucketsBefore);
    expect(
      await container.useCases.instruments.getComparison.execute(USER_A, {}),
    ).toEqual(comparisonBefore);
    expect(
      await container.useCases.instruments.getDetail.execute(
        USER_A,
        demoEtf.instrument.id,
        { year: 2026 },
      ),
    ).toEqual(detailBefore);
    expect(
      await container.useCases.watchlist.getComparison.execute(USER_A, {}),
    ).toEqual(wlComparisonBefore);
    expect(
      await container.useCases.watchlist.getDetail.execute(
        USER_A,
        demoWlEtf.instrument.id,
        { year: 2026 },
      ),
    ).toEqual(wlDetailBefore);

    // Preferencias restauradas con updatedAt del Clock
    const restoredSettings =
      await container.useCases.settings.get.execute(USER_A);
    expect(restoredSettings).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 35,
      anomalyAlertsEnabled: false,
      lastBackupAt: null,
      updatedAt: "2026-11-19T09:30:00.000Z",
    });

    // USER_B permanece 100% intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_B),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_B),
    ).toBe(1);
  });

  it("ImportBackupJson en v3 asegura el benchmark MSCI World (2001-2025) en Análisis y Watchlist si el backup no los incluía", async () => {
    const backupV3 = buildPortableBackupV3(clock, "import-v3-no-benchmark");
    const nonAnalysisBenchmarks = backupV3.data.analysisInstruments.filter(
      (i) => i.benchmarkKey !== MSCI_WORLD_BENCHMARK_KEY,
    );
    const nonAnalysisIds = new Set(nonAnalysisBenchmarks.map((i) => i.id));
    const nonWlBenchmarks = backupV3.data.watchlistInstruments
      .filter((i) => i.benchmarkKey !== MSCI_WORLD_BENCHMARK_KEY)
      .map((i) => ({
        ...i,
        benchmarkInstrumentId:
          backupV3.data.watchlistInstruments.find(
            (b) => b.id === i.benchmarkInstrumentId,
          )?.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY
            ? null
            : i.benchmarkInstrumentId,
      }));
    const nonWlIds = new Set(nonWlBenchmarks.map((i) => i.id));

    const backupWithoutMsci: BackupFileV3Dto = {
      ...backupV3,
      data: {
        ...backupV3.data,
        analysisInstruments: nonAnalysisBenchmarks,
        instrumentAnnualReturns: backupV3.data.instrumentAnnualReturns.filter(
          (r) => nonAnalysisIds.has(r.instrumentId),
        ),
        instrumentMonthlyReturns: backupV3.data.instrumentMonthlyReturns.filter(
          (r) => nonAnalysisIds.has(r.instrumentId),
        ),
        watchlistInstruments: nonWlBenchmarks,
        watchlistLinks: backupV3.data.watchlistLinks.filter((l) =>
          nonWlIds.has(l.instrumentId),
        ),
        watchlistTags: backupV3.data.watchlistTags.filter((t) =>
          nonWlIds.has(t.instrumentId),
        ),
        watchlistAnnualReturns: backupV3.data.watchlistAnnualReturns.filter((r) =>
          nonWlIds.has(r.instrumentId),
        ),
        watchlistMonthlyReturns: backupV3.data.watchlistMonthlyReturns.filter(
          (r) => nonWlIds.has(r.instrumentId),
        ),
      },
    };

    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      backupWithoutMsci,
    );
    expect(result.imported).toBe(true);

    // BD contiene los instrumentos importados + MSCI World auto-asegurado en Análisis y Watchlist
    const allAnalysis =
      await container.repositories.analysisInstruments.findAll(USER_A);
    expect(allAnalysis).toHaveLength(nonAnalysisBenchmarks.length + 1);
    const ensuredAnalysis = allAnalysis.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(ensuredAnalysis?.isBenchmark).toBe(true);

    const allWatchlist =
      await container.repositories.watchlistInstruments.findAll(USER_A);
    expect(allWatchlist).toHaveLength(nonWlBenchmarks.length + 1);
    const ensuredWl = allWatchlist.find(
      (i) => i.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(ensuredWl?.isBenchmark).toBe(true);
    if (ensuredWl) {
      const wlAnnuals =
        await container.repositories.watchlistAnnualReturns.findByInstrument(
          USER_A,
          ensuredWl.id,
        );
      expect(wlAnnuals).toHaveLength(25);
    }
  });

  it("ImportBackupJson lanza ValidationError con details.errors ante v6 o FK rota en v4 sin alterar los datos existentes", async () => {
    const seeded = await seedExistingUserData(container, USER_A);
    const validV4 = buildPortableBackupV4(clock, "broken-import-v4");
    const firstWlAnnual = validV4.data.watchlistAnnualReturns[0];
    expect(firstWlAnnual).toBeDefined();
    if (!firstWlAnnual) {
      return;
    }

    // 1. Fallo de esquema (schemaVersion: 6)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV4,
        schemaVersion: 6,
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ValidationError);
      const validationErr = err as ValidationError;
      expect(Array.isArray(validationErr.details?.errors)).toBe(true);
      expect(
        (validationErr.details?.errors as string[]).length,
      ).toBeGreaterThan(0);
      return true;
    });

    // 2. Fallo de integridad referencial Watchlist (FK instrumentId rota)
    await expect(
      container.useCases.backup.importJson.execute(USER_A, {
        ...validV4,
        data: {
          ...validV4.data,
          watchlistAnnualReturns: [
            {
              ...firstWlAnnual,
              instrumentId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ValidationError);
      const validationErr = err as ValidationError;
      const errors = validationErr.details?.errors as string[] | undefined;
      expect(Array.isArray(errors)).toBe(true);
      expect(
        errors?.some((e) =>
          e.includes("99999999-9999-4999-8999-999999999999"),
        ),
      ).toBe(true);
      return true;
    });

    // Datos previos intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (
        await container.repositories.watchlistInstruments.findById(
          USER_A,
          seeded.watchlistInstrumentId,
        )
      )?.name,
    ).toBe(`Watchlist Original ${USER_A}`);
  });

  it("ROLLBACK REAL obligatorio en v4: si falla bucketTargets.insertMany dentro de UnitOfWork, SQLite revierte el 100% conservando intactos patrimonio, análisis, watchlist y cubos originales", async () => {
    const seededA = await seedExistingUserData(container, USER_A);
    const seededB = await seedExistingUserData(container, USER_B);
    const incomingBackup = buildPortableBackupV4(
      clock,
      "rollback-incoming-v4",
    );

    const executedSteps: string[] = [];

    const failingUnitOfWork = new DrizzleUnitOfWork<ImportBackupRepositories>(
      container.db,
      (tx) => {
        const accountsRepo = new DrizzleAccountRepository(tx);
        const flowsRepo = new DrizzleMonthlyFlowRepository(tx);
        const vehiclesRepo = new DrizzleVehicleRepository(tx);
        const valuationsRepo = new DrizzleValuationRepository(tx);
        const txRepo = new DrizzleCapitalTransactionRepository(tx);
        const goalsRepo = new DrizzleAnnualGoalRepository(tx);
        const settingsRepo = new DrizzleAppSettingsRepository(tx);
        const instrumentsRepo = new DrizzleAnalysisInstrumentRepository(tx);
        const annualsRepo = new DrizzleInstrumentAnnualReturnRepository(tx);
        const monthliesRepo = new DrizzleInstrumentMonthlyReturnRepository(tx);
        const wlInstrumentsRepo = new DrizzleWatchlistInstrumentRepository(tx);
        const wlLinksRepo = new DrizzleWatchlistLinkRepository(tx);
        const wlTagsRepo = new DrizzleWatchlistTagRepository(tx);
        const wlAnnualsRepo = new DrizzleWatchlistAnnualReturnRepository(tx);
        const wlMonthliesRepo = new DrizzleWatchlistMonthlyReturnRepository(tx);
        const bucketTargetsRepo = new DrizzleBucketTargetRepository(tx);

        return {
          accounts: {
            deleteAllByUser: async (u) => {
              await accountsRepo.deleteAllByUser(u);
              executedSteps.push("delete:accounts");
            },
            insertMany: async (u, items) => {
              await accountsRepo.insertMany(u, items);
              executedSteps.push("insert:accounts");
            },
          },
          monthlyFlows: {
            deleteAllByUser: async (u) => {
              await flowsRepo.deleteAllByUser(u);
              executedSteps.push("delete:monthlyFlows");
            },
            insertMany: async (u, items) => {
              await flowsRepo.insertMany(u, items);
              executedSteps.push("insert:monthlyFlows");
            },
          },
          vehicles: {
            deleteAllByUser: async (u) => {
              await vehiclesRepo.deleteAllByUser(u);
              executedSteps.push("delete:vehicles");
            },
            insertMany: async (u, items) => {
              await vehiclesRepo.insertMany(u, items);
              executedSteps.push("insert:vehicles");
            },
          },
          valuations: {
            deleteAllByUser: async (u) => {
              await valuationsRepo.deleteAllByUser(u);
              executedSteps.push("delete:valuations");
            },
            insertMany: async (u, items) => {
              await valuationsRepo.insertMany(u, items);
              executedSteps.push("insert:valuations");
            },
          },
          transactions: {
            deleteAllByUser: async (u) => {
              await txRepo.deleteAllByUser(u);
              executedSteps.push("delete:transactions");
            },
            insertMany: async (u, items) => {
              await txRepo.insertMany(u, items);
              executedSteps.push("insert:transactions");
            },
          },
          goals: {
            deleteAllByUser: async (u) => {
              await goalsRepo.deleteAllByUser(u);
              executedSteps.push("delete:goals");
            },
            insertMany: async (u, items) => {
              await goalsRepo.insertMany(u, items);
              executedSteps.push("insert:goals");
            },
          },
          settings: {
            upsert: async (u, s) => {
              await settingsRepo.upsert(u, s);
              executedSteps.push("upsert:settings");
            },
          },
          analysisInstruments: {
            deleteAllByUser: async (u) => {
              await instrumentsRepo.deleteAllByUser(u);
              executedSteps.push("delete:analysisInstruments");
            },
            insertMany: async (u, items) => {
              await instrumentsRepo.insertMany(u, items);
              executedSteps.push("insert:analysisInstruments");
            },
          },
          instrumentAnnualReturns: {
            deleteAllByUser: async (u) => {
              await annualsRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentAnnualReturns");
            },
            insertMany: async (u, items) => {
              await annualsRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentAnnualReturns");
            },
          },
          instrumentMonthlyReturns: {
            deleteAllByUser: async (u) => {
              await monthliesRepo.deleteAllByUser(u);
              executedSteps.push("delete:instrumentMonthlyReturns");
            },
            insertMany: async (u, items) => {
              await monthliesRepo.insertMany(u, items);
              executedSteps.push("insert:instrumentMonthlyReturns");
            },
          },
          watchlistInstruments: {
            deleteAllByUser: async (u) => {
              await wlInstrumentsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistInstruments");
            },
            insertMany: async (u, items) => {
              await wlInstrumentsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistInstruments");
            },
          },
          watchlistLinks: {
            deleteAllByUser: async (u) => {
              await wlLinksRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistLinks");
            },
            insertMany: async (u, items) => {
              await wlLinksRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistLinks");
            },
          },
          watchlistTags: {
            deleteAllByUser: async (u) => {
              await wlTagsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistTags");
            },
            insertMany: async (u, items) => {
              await wlTagsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistTags");
            },
          },
          watchlistAnnualReturns: {
            deleteAllByUser: async (u) => {
              await wlAnnualsRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistAnnualReturns");
            },
            insertMany: async (u, items) => {
              await wlAnnualsRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistAnnualReturns");
            },
          },
          watchlistMonthlyReturns: {
            deleteAllByUser: async (u) => {
              await wlMonthliesRepo.deleteAllByUser(u);
              executedSteps.push("delete:watchlistMonthlyReturns");
            },
            insertMany: async (u, items) => {
              await wlMonthliesRepo.insertMany(u, items);
              executedSteps.push("insert:watchlistMonthlyReturns");
            },
          },
          bucketTargets: {
            deleteAllByUser: async (u) => {
              await bucketTargetsRepo.deleteAllByUser(u);
              executedSteps.push("delete:bucketTargets");
            },
            insertMany: async () => {
              throw new Error(
                "Fallo controlado de inserción en bucket_targets en backup v4",
              );
            },
          },
        };
      },
    );

    const importUseCase = new ImportBackupJsonUseCase(failingUnitOfWork, clock);

    await expect(
      importUseCase.execute(USER_A, incomingBackup),
    ).rejects.toThrow(
      "Fallo controlado de inserción en bucket_targets en backup v4",
    );

    // Confirmar orden estricto de FKs sobre las 16 tablas antes del fallo
    expect(executedSteps).toEqual([
      "delete:bucketTargets",
      "delete:watchlistMonthlyReturns",
      "delete:watchlistAnnualReturns",
      "delete:watchlistTags",
      "delete:watchlistLinks",
      "delete:watchlistInstruments",
      "delete:instrumentMonthlyReturns",
      "delete:instrumentAnnualReturns",
      "delete:analysisInstruments",
      "delete:transactions",
      "delete:monthlyFlows",
      "delete:valuations",
      "delete:goals",
      "delete:accounts",
      "delete:vehicles",
      "upsert:settings",
      "insert:accounts",
      "insert:vehicles",
      "insert:monthlyFlows",
      "insert:valuations",
      "insert:transactions",
      "insert:goals",
      "insert:analysisInstruments",
      "insert:instrumentAnnualReturns",
      "insert:instrumentMonthlyReturns",
      "insert:watchlistInstruments",
      "insert:watchlistLinks",
      "insert:watchlistTags",
      "insert:watchlistAnnualReturns",
      "insert:watchlistMonthlyReturns",
    ]);

    // Rollback real verificado en SQLite: patrimonio, análisis, watchlist y objetivos de cubos originales de USER_A intactos
    expect(await container.repositories.accounts.countByUser(USER_A)).toBe(2);
    expect(
      (await container.repositories.bucketTargets.findAll(USER_A))[0]
        ?.targetBps,
    ).toBe(2000);
    expect(
      (
        await container.repositories.accounts.findById(
          USER_A,
          seededA.accountIds[0],
        )
      )?.name,
    ).toBe(`Cuenta 1 ${USER_A}`);
    expect(await container.repositories.vehicles.countByUser(USER_A)).toBe(2);
    expect(
      await container.repositories.analysisInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistInstruments.countByUser(USER_A),
    ).toBe(1);
    expect(
      (
        await container.repositories.watchlistInstruments.findById(
          USER_A,
          seededA.watchlistInstrumentId,
        )
      )?.name,
    ).toBe(`Watchlist Original ${USER_A}`);
    expect(
      await container.repositories.watchlistLinks.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistTags.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistAnnualReturns.countByUser(USER_A),
    ).toBe(1);
    expect(
      await container.repositories.watchlistMonthlyReturns.countByUser(USER_A),
    ).toBe(1);

    const settingsAfter = await container.useCases.settings.get.execute(USER_A);
    expect(settingsAfter.anomalyThresholdPct).toBe(42);
    expect(settingsAfter.anomalyAlertsEnabled).toBe(false);
    expect(settingsAfter.lastBackupAt).toBe("2026-10-01T10:00:00.000Z");

    // USER_B también permanece intacto
    expect(await container.repositories.accounts.countByUser(USER_B)).toBe(2);
    expect(
      await container.repositories.watchlistInstruments.findById(
        USER_B,
        seededB.watchlistInstrumentId,
      ),
    ).not.toBeNull();
  });

  it("ImportBackupJson normaliza textos (trim, isinOrTicker, notes, analysisInstruments) y deduplica goal.scopeIds", async () => {
    const validBackup = buildPortableBackupV2(clock, "normalize-import-v2");
    const firstAccount = validBackup.data.accounts[0];
    const firstVehicle = validBackup.data.vehicles[0];
    const firstTx = validBackup.data.transactions[0];
    const accountsGoal = validBackup.data.goals.find(
      (g) => g.scope === "accounts",
    );
    const fundInstrument = validBackup.data.analysisInstruments.find(
      (i) => i.type === "fund",
    );
    if (
      !firstAccount ||
      !firstVehicle ||
      !firstTx ||
      !accountsGoal ||
      !fundInstrument
    ) {
      return;
    }

    const paddedBackup: BackupFileV2Dto = {
      ...validBackup,
      data: {
        ...validBackup.data,
        accounts: [
          {
            ...firstAccount,
            name: "  Cuenta Nómina  ",
            institution: "  BBVA  ",
          },
          ...validBackup.data.accounts.slice(1),
        ],
        vehicles: [
          {
            ...firstVehicle,
            name: "  Vanguard Global  ",
            institution: "  MyInvestor  ",
            isinOrTicker: "  ie00b03hd191  ",
          },
          ...validBackup.data.vehicles.slice(1),
        ],
        transactions: [
          {
            ...firstTx,
            notes: "   ",
          },
          ...validBackup.data.transactions.slice(1),
        ],
        goals: validBackup.data.goals.map((g) =>
          g.id === accountsGoal.id
            ? {
                ...g,
                name: "  Techo de gasto  ",
                scopeIds: [firstAccount.id, firstAccount.id],
              }
            : g,
        ),
        analysisInstruments: validBackup.data.analysisInstruments.map((i) =>
          i.id === fundInstrument.id
            ? {
                ...i,
                name: "  Vanguard Global Index  ",
                isinOrTicker: "   ",
                notes: "   ",
              }
            : i,
        ),
      },
    };

    const result = await container.useCases.backup.importJson.execute(
      USER_A,
      paddedBackup,
    );
    expect(result.imported).toBe(true);

    const restoredAccount = await container.repositories.accounts.findById(
      USER_A,
      firstAccount.id,
    );
    expect(restoredAccount?.name).toBe("Cuenta Nómina");
    expect(restoredAccount?.institution).toBe("BBVA");

    const restoredVehicle = await container.repositories.vehicles.findById(
      USER_A,
      firstVehicle.id,
    );
    expect(restoredVehicle?.isinOrTicker).toBe("IE00B03HD191");

    const restoredTx = await container.repositories.transactions.findById(
      USER_A,
      firstTx.id,
    );
    expect(restoredTx?.notes).toBeNull();

    const restoredGoal = await container.repositories.goals.findById(
      USER_A,
      accountsGoal.id,
    );
    expect(restoredGoal?.scopeIds).toEqual([firstAccount.id]);

    const restoredInstrument =
      await container.repositories.analysisInstruments.findById(
        USER_A,
        fundInstrument.id,
      );
    expect(restoredInstrument?.name).toBe("Vanguard Global Index");
    expect(restoredInstrument?.isinOrTicker).toBeNull();
    expect(restoredInstrument?.notes).toBeNull();
  });
});
