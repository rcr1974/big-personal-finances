import {
  createDefaultAppSettings,
  DEFAULT_CURRENCY,
} from "@/domain/entities/AppSettings";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  InstrumentAnnualReturnRepository,
  InstrumentDividendSnapshotRepository,
  InstrumentMonthlyReturnRepository,
  InstrumentXRaySnapshotRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  BackupFileV6Schema,
  type BackupFileV6Dto,
} from "@/shared/contracts/backup.contract";

export interface ExportBackupRepositories {
  readonly accounts: Pick<AccountRepository, "findAll">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "findAll">;
  readonly vehicles: Pick<VehicleRepository, "findAll">;
  readonly valuations: Pick<ValuationRepository, "findAll">;
  readonly transactions: Pick<CapitalTransactionRepository, "findAll">;
  readonly goals: Pick<AnnualGoalRepository, "findAll">;
  readonly settings: Pick<AppSettingsRepository, "findByUserId" | "upsert">;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findAll"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findAll"
  >;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
  readonly watchlistLinks: Pick<WatchlistLinkRepository, "findAll">;
  readonly watchlistTags: Pick<WatchlistTagRepository, "findAll">;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findAll"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findAll"
  >;
  readonly bucketTargets: Pick<BucketTargetRepository, "findAll">;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findAll"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findAll"
  >;
}

export class ExportBackupJsonUseCase {
  private readonly unitOfWork: UnitOfWork<ExportBackupRepositories>;
  private readonly clock: Clock;
  private readonly appVersion: string;

  constructor(
    unitOfWork: UnitOfWork<ExportBackupRepositories>,
    clock: Clock,
    appVersion = "1.0.0",
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
    this.appVersion = appVersion;
  }

  async execute(userId: string): Promise<BackupFileV6Dto> {
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const [
        existingSettings,
        accounts,
        monthlyFlows,
        vehicles,
        valuations,
        transactions,
        goals,
        analysisInstruments,
        instrumentAnnualReturns,
        instrumentMonthlyReturns,
        watchlistInstruments,
        watchlistLinks,
        watchlistTags,
        watchlistAnnualReturns,
        watchlistMonthlyReturns,
        bucketTargets,
        instrumentXraySnapshots,
        instrumentDividendSnapshots,
      ] = await Promise.all([
        repos.settings.findByUserId(userId),
        repos.accounts.findAll(userId, { includeArchived: true }),
        repos.monthlyFlows.findAll(userId),
        repos.vehicles.findAll(userId, { includeArchived: true }),
        repos.valuations.findAll(userId),
        repos.transactions.findAll(userId),
        repos.goals.findAll(userId),
        repos.analysisInstruments.findAll(userId),
        repos.instrumentAnnualReturns.findAll(userId),
        repos.instrumentMonthlyReturns.findAll(userId),
        repos.watchlistInstruments.findAll(userId),
        repos.watchlistLinks.findAll(userId),
        repos.watchlistTags.findAll(userId),
        repos.watchlistAnnualReturns.findAll(userId),
        repos.watchlistMonthlyReturns.findAll(userId),
        repos.bucketTargets.findAll(userId),
        repos.instrumentXraySnapshots.findAll(userId),
        repos.instrumentDividendSnapshots.findAll(userId),
      ]);

      const baseSettings =
        existingSettings ?? createDefaultAppSettings(userId, nowIso);
      const updatedSettings = {
        ...baseSettings,
        currency: DEFAULT_CURRENCY,
        lastBackupAt: nowIso,
        updatedAt: nowIso,
      };

      await repos.settings.upsert(userId, updatedSettings);

      return BackupFileV6Schema.parse({
        schemaVersion: 6,
        exportedAt: nowIso,
        appVersion: this.appVersion,
        data: {
          settings: {
            currency: DEFAULT_CURRENCY,
            anomalyThresholdPct: updatedSettings.anomalyThresholdPct,
            anomalyAlertsEnabled: updatedSettings.anomalyAlertsEnabled,
          },
          accounts: accounts.map(({ userId: _userId, ...rest }) => rest),
          monthlyFlows: monthlyFlows.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          vehicles: vehicles.map(({ userId: _userId, ...rest }) => rest),
          valuations: valuations.map(({ userId: _userId, ...rest }) => rest),
          transactions: transactions.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          goals: goals.map(({ userId: _userId, ...rest }) => ({
            ...rest,
            scopeIds: [...rest.scopeIds],
          })),
          analysisInstruments: analysisInstruments.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          instrumentAnnualReturns: instrumentAnnualReturns.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          instrumentMonthlyReturns: instrumentMonthlyReturns.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          watchlistInstruments: watchlistInstruments.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          watchlistLinks: watchlistLinks.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          watchlistTags: watchlistTags.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          watchlistAnnualReturns: watchlistAnnualReturns.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          watchlistMonthlyReturns: watchlistMonthlyReturns.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          bucketTargets: bucketTargets.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          instrumentXraySnapshots: instrumentXraySnapshots.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          instrumentDividendSnapshots: instrumentDividendSnapshots.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
        },
      });
    });
  }
}
