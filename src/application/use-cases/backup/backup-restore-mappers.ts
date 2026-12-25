import type {
  Account,
  AnalysisInstrument,
  AnnualGoal,
  AppSettings,
  BucketTarget,
  CapitalTransaction,
  InstrumentAnnualReturn,
  InstrumentMonthlyReturn,
  MonthlyFlow,
  Valuation,
  Vehicle,
  WatchlistAnnualReturn,
  WatchlistInstrument,
  WatchlistLink,
  WatchlistMonthlyReturn,
  WatchlistTag,
} from "@/domain/entities";
import { DEFAULT_CURRENCY } from "@/domain/entities/AppSettings";
import { sortBucketTargetsCanonical } from "@/domain/entities/BucketTarget";
import { normalizeWatchlistTag } from "@/domain/entities/WatchlistTag";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredBackupData {
  readonly settings: AppSettings;
  readonly accounts: Account[];
  readonly vehicles: Vehicle[];
  readonly monthlyFlows: MonthlyFlow[];
  readonly valuations: Valuation[];
  readonly transactions: CapitalTransaction[];
  readonly goals: AnnualGoal[];
  readonly analysisInstruments: AnalysisInstrument[];
  readonly instrumentAnnualReturns: InstrumentAnnualReturn[];
  readonly instrumentMonthlyReturns: InstrumentMonthlyReturn[];
  readonly watchlistInstruments: WatchlistInstrument[];
  readonly watchlistLinks: WatchlistLink[];
  readonly watchlistTags: WatchlistTag[];
  readonly watchlistAnnualReturns: WatchlistAnnualReturn[];
  readonly watchlistMonthlyReturns: WatchlistMonthlyReturn[];
  readonly bucketTargets: BucketTarget[];
}

function normalizeOptionalTrimmed(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalUppercase(value: string | null): string | null {
  const trimmed = normalizeOptionalTrimmed(value);
  return trimmed !== null ? trimmed.toUpperCase() : null;
}

function normalizeZeroBps(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function orderWatchlistInstrumentsForInsert(
  instruments: readonly WatchlistInstrument[],
): WatchlistInstrument[] {
  const byId = new Map<string, WatchlistInstrument>();
  for (const item of instruments) {
    byId.set(item.id, item);
  }

  const ordered: WatchlistInstrument[] = [];
  const visited = new Set<string>();

  const visit = (item: WatchlistInstrument): void => {
    if (visited.has(item.id)) {
      return;
    }
    visited.add(item.id);
    if (item.benchmarkInstrumentId !== null) {
      const parent = byId.get(item.benchmarkInstrumentId);
      if (parent !== undefined) {
        visit(parent);
      }
    }
    ordered.push(item);
  };

  for (const item of instruments) {
    visit(item);
  }

  return ordered;
}

function mapCoreBackupEntities(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): Pick<
  RestoredBackupData,
  | "settings"
  | "accounts"
  | "vehicles"
  | "monthlyFlows"
  | "valuations"
  | "transactions"
  | "goals"
  | "bucketTargets"
> {
  const settings: AppSettings = {
    userId,
    currency: DEFAULT_CURRENCY,
    anomalyThresholdPct: backup.data.settings.anomalyThresholdPct,
    anomalyAlertsEnabled: backup.data.settings.anomalyAlertsEnabled,
    lastBackupAt: null,
    updatedAt: nowIso,
  };

  const accounts: Account[] =
    backup.schemaVersion === 4 || backup.schemaVersion === 5
      ? backup.data.accounts.map((item) => ({
          ...item,
          name: item.name.trim(),
          institution: item.institution.trim(),
          bucketKey: item.bucketKey,
          kidRiskLevel: item.kidRiskLevel,
          userId,
        }))
      : backup.data.accounts.map((item) => ({
          ...item,
          name: item.name.trim(),
          institution: item.institution.trim(),
          bucketKey: null,
          kidRiskLevel: null,
          userId,
        }));

  const vehicles: Vehicle[] =
    backup.schemaVersion === 5
      ? backup.data.vehicles.map((item) => ({
          ...item,
          name: item.name.trim(),
          institution: item.institution.trim(),
          isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
          yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
          bucketKey: item.bucketKey,
          kidRiskLevel: item.kidRiskLevel,
          userId,
        }))
      : backup.schemaVersion === 4
        ? backup.data.vehicles.map((item) => ({
            ...item,
            name: item.name.trim(),
            institution: item.institution.trim(),
            isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
            yahooTicker: null,
            bucketKey: item.bucketKey,
            kidRiskLevel: item.kidRiskLevel,
            userId,
          }))
        : backup.data.vehicles.map((item) => ({
            ...item,
            name: item.name.trim(),
            institution: item.institution.trim(),
            isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
            yahooTicker: null,
            bucketKey: null,
            kidRiskLevel: null,
            userId,
          }));

  const monthlyFlows: MonthlyFlow[] = backup.data.monthlyFlows.map((item) => ({
    ...item,
    userId,
  }));
  const valuations: Valuation[] = backup.data.valuations.map((item) => ({
    ...item,
    userId,
  }));
  const transactions: CapitalTransaction[] = backup.data.transactions.map(
    (item) => ({
      ...item,
      notes: normalizeOptionalTrimmed(item.notes),
      userId,
    }),
  );
  const goals: AnnualGoal[] = backup.data.goals.map((item) => ({
    ...item,
    name: item.name.trim(),
    userId,
    scopeIds: Array.from(new Set(item.scopeIds)),
  }));
  const bucketTargets: BucketTarget[] =
    backup.schemaVersion === 4 || backup.schemaVersion === 5
      ? sortBucketTargetsCanonical(
          backup.data.bucketTargets.map((item) => ({ ...item, userId })),
        )
      : [];

  return {
    settings,
    accounts,
    vehicles,
    monthlyFlows,
    valuations,
    transactions,
    goals,
    bucketTargets,
  };
}

function mapAnalysisBackupEntities(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): Pick<
  RestoredBackupData,
  | "analysisInstruments"
  | "instrumentAnnualReturns"
  | "instrumentMonthlyReturns"
> {
  if (backup.schemaVersion === 1) {
    const benchmarkSeed = DefaultBenchmarkSeed.build({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    return {
      analysisInstruments: [benchmarkSeed.instrument],
      instrumentAnnualReturns: [...benchmarkSeed.annualReturns],
      instrumentMonthlyReturns: [],
    };
  }

  const analysisInstruments: AnalysisInstrument[] =
    backup.schemaVersion === 5
      ? backup.data.analysisInstruments.map((item) => ({
          ...item,
          name: item.name.trim(),
          isinOrTicker: normalizeOptionalTrimmed(item.isinOrTicker),
          yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
          benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
          notes: normalizeOptionalTrimmed(item.notes),
          userId,
        }))
      : backup.data.analysisInstruments.map((item) => ({
          ...item,
          name: item.name.trim(),
          isinOrTicker: normalizeOptionalTrimmed(item.isinOrTicker),
          yahooTicker: null,
          benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
          notes: normalizeOptionalTrimmed(item.notes),
          userId,
        }));

  const instrumentAnnualReturns: InstrumentAnnualReturn[] =
    backup.data.instrumentAnnualReturns.map((item) => ({
      ...item,
      returnBps: normalizeZeroBps(item.returnBps),
      userId,
    }));

  const instrumentMonthlyReturns: InstrumentMonthlyReturn[] =
    backup.data.instrumentMonthlyReturns.map((item) => ({
      ...item,
      returnBps:
        item.returnBps === null ? null : normalizeZeroBps(item.returnBps),
      userId,
    }));

  const hasDefaultBenchmark = analysisInstruments.some(
    (item) => item.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
  );
  if (!hasDefaultBenchmark) {
    const benchmarkSeed = DefaultBenchmarkSeed.build({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    analysisInstruments.push(benchmarkSeed.instrument);
    instrumentAnnualReturns.push(...benchmarkSeed.annualReturns);
  }

  return {
    analysisInstruments,
    instrumentAnnualReturns,
    instrumentMonthlyReturns,
  };
}

function mapWatchlistBackupEntities(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): Pick<
  RestoredBackupData,
  | "watchlistInstruments"
  | "watchlistLinks"
  | "watchlistTags"
  | "watchlistAnnualReturns"
  | "watchlistMonthlyReturns"
> {
  if (backup.schemaVersion === 1 || backup.schemaVersion === 2) {
    const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    return {
      watchlistInstruments: [wlBenchmarkSeed.instrument],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [...wlBenchmarkSeed.annualReturns],
      watchlistMonthlyReturns: [],
    };
  }

  const mappedWlInstruments: WatchlistInstrument[] =
    backup.schemaVersion === 5
      ? backup.data.watchlistInstruments.map((item) => ({
          ...item,
          name: item.name.trim(),
          isin: normalizeOptionalUppercase(item.isin),
          ticker: normalizeOptionalUppercase(item.ticker),
          yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
          morningstarId: normalizeOptionalUppercase(item.morningstarId),
          assetManager: normalizeOptionalTrimmed(item.assetManager),
          benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
          benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
          description: normalizeOptionalTrimmed(item.description),
          notes: normalizeOptionalTrimmed(item.notes),
          userId,
        }))
      : backup.data.watchlistInstruments.map((item) => ({
          ...item,
          name: item.name.trim(),
          isin: normalizeOptionalUppercase(item.isin),
          ticker: normalizeOptionalUppercase(item.ticker),
          yahooTicker: null,
          morningstarId: normalizeOptionalUppercase(item.morningstarId),
          assetManager: normalizeOptionalTrimmed(item.assetManager),
          benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
          benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
          description: normalizeOptionalTrimmed(item.description),
          notes: normalizeOptionalTrimmed(item.notes),
          userId,
        }));

  const watchlistLinks: WatchlistLink[] = backup.data.watchlistLinks.map(
    (item) => ({
      ...item,
      label: item.label.trim(),
      url: item.url.trim(),
      userId,
    }),
  );

  const watchlistTags: WatchlistTag[] = backup.data.watchlistTags.map(
    (item) => {
      const normalized = normalizeWatchlistTag(item.tag);
      return {
        ...item,
        tag: normalized.tag,
        normalizedTag: normalized.normalizedTag,
        userId,
      };
    },
  );

  const watchlistAnnualReturns: WatchlistAnnualReturn[] =
    backup.data.watchlistAnnualReturns.map((item) => ({
      ...item,
      returnBps: normalizeZeroBps(item.returnBps),
      userId,
    }));

  const watchlistMonthlyReturns: WatchlistMonthlyReturn[] =
    backup.data.watchlistMonthlyReturns.map((item) => ({
      ...item,
      returnBps:
        item.returnBps === null ? null : normalizeZeroBps(item.returnBps),
      userId,
    }));

  const hasDefaultWatchlistBenchmark = mappedWlInstruments.some(
    (item) => item.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
  );
  if (!hasDefaultWatchlistBenchmark) {
    const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    mappedWlInstruments.push(wlBenchmarkSeed.instrument);
    watchlistAnnualReturns.push(...wlBenchmarkSeed.annualReturns);
  }

  return {
    watchlistInstruments:
      orderWatchlistInstrumentsForInsert(mappedWlInstruments),
    watchlistLinks,
    watchlistTags,
    watchlistAnnualReturns,
    watchlistMonthlyReturns,
  };
}

export function buildRestoredBackupData(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): RestoredBackupData {
  return {
    ...mapCoreBackupEntities(backup, userId, nowIso),
    ...mapAnalysisBackupEntities(backup, userId, nowIso),
    ...mapWatchlistBackupEntities(backup, userId, nowIso),
  };
}
