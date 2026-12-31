import type {
  Account,
  AnalysisInstrument,
  AnnualGoal,
  AppSettings,
  BucketTarget,
  CapitalTransaction,
  CatalogOption,
  CustomStressCrisis,
  InstrumentAnnualReturn,
  InstrumentDividendSnapshot,
  InstrumentMonthlyReturn,
  InstrumentXRaySnapshot,
  MarketFundMonthlyQuote,
  MarketFundSheet,
  MonthlyFlow,
  RetirementScenario,
  StressTestAssumption,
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
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import {
  mapEnrichmentBackupSnapshots,
  mapWatchlistBackupEntities,
} from "./backup-restore-enrichment.mapper";
import { mapCatalogOptionsBackupEntities } from "./backup-restore-catalog-options.mapper";
import { mapMarketFundSheetBackupEntities } from "./backup-restore-market-sheet.mapper";
import { mapRetirementBackupEntities } from "./backup-restore-retirement.mapper";
import { mapStressTestBackupEntities } from "./backup-restore-stress-test.mapper";

export interface RestoredBackupData {
  readonly settings: AppSettings;
  readonly catalogOptions: CatalogOption[];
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
  readonly instrumentXraySnapshots: InstrumentXRaySnapshot[];
  readonly instrumentDividendSnapshots: InstrumentDividendSnapshot[];
  readonly stressTestAssumptions: StressTestAssumption[];
  readonly stressTestCustomCrises: CustomStressCrisis[];
  readonly retirementScenarios: RetirementScenario[];
  readonly marketFundSheets: MarketFundSheet[];
  readonly marketFundMonthlyQuotes: MarketFundMonthlyQuote[];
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

function mapBackupAccounts(
  backup: BackupFileDto,
  userId: string,
): Account[] {
  const hasBuckets =
    backup.schemaVersion !== 1 &&
    backup.schemaVersion !== 2 &&
    backup.schemaVersion !== 3;
  return hasBuckets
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
}

function mapBackupVehicles(
  backup: BackupFileDto,
  userId: string,
): Vehicle[] {
  if (
    backup.schemaVersion === 5 ||
    backup.schemaVersion === 6 ||
    backup.schemaVersion === 7 ||
    backup.schemaVersion === 8 ||
    backup.schemaVersion === 9 ||
    backup.schemaVersion === 10 ||
    backup.schemaVersion === 11
  ) {
    return backup.data.vehicles.map((item) => ({
      ...item,
      name: item.name.trim(),
      institution: item.institution.trim(),
      isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
      yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
      bucketKey: item.bucketKey,
      kidRiskLevel: item.kidRiskLevel,
      userId,
    }));
  }
  if (backup.schemaVersion === 4) {
    return backup.data.vehicles.map((item) => ({
      ...item,
      name: item.name.trim(),
      institution: item.institution.trim(),
      isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
      yahooTicker: null,
      bucketKey: item.bucketKey,
      kidRiskLevel: item.kidRiskLevel,
      userId,
    }));
  }
  return backup.data.vehicles.map((item) => ({
    ...item,
    name: item.name.trim(),
    institution: item.institution.trim(),
    isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
    yahooTicker: null,
    bucketKey: null,
    kidRiskLevel: null,
    userId,
  }));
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

  const accounts = mapBackupAccounts(backup, userId);
  const vehicles = mapBackupVehicles(backup, userId);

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
    backup.schemaVersion !== 1 &&
    backup.schemaVersion !== 2 &&
    backup.schemaVersion !== 3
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
    backup.schemaVersion === 5 ||
    backup.schemaVersion === 6 ||
    backup.schemaVersion === 7 ||
    backup.schemaVersion === 8 ||
    backup.schemaVersion === 9 ||
    backup.schemaVersion === 10 ||
    backup.schemaVersion === 11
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

export function buildRestoredBackupData(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): RestoredBackupData {
  return {
    ...mapCatalogOptionsBackupEntities(backup, userId, nowIso),
    ...mapCoreBackupEntities(backup, userId, nowIso),
    ...mapAnalysisBackupEntities(backup, userId, nowIso),
    ...mapWatchlistBackupEntities(backup, userId, nowIso),
    ...mapEnrichmentBackupSnapshots(backup, userId),
    ...mapStressTestBackupEntities(backup, userId),
    ...mapRetirementBackupEntities(backup, userId),
    ...mapMarketFundSheetBackupEntities(backup, userId),
  };
}
