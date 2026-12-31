import { parseOutputDto } from "@/application/helpers/parse-output-dto";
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
  CatalogOptionRepository,
  CustomStressCrisisRepository,
  InstrumentAnnualReturnRepository,
  InstrumentDividendSnapshotRepository,
  InstrumentMonthlyReturnRepository,
  InstrumentXRaySnapshotRepository,
  MarketFundMonthlyQuoteRepository,
  MarketFundSheetRepository,
  MonthlyFlowRepository,
  RetirementScenarioRepository,
  StressTestAssumptionRepository,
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
  BackupFileV11Schema,
  type BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";
import { ensureCatalogOptionsSeeded } from "./catalog-options.helpers";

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
  readonly stressTestAssumptions: Pick<
    StressTestAssumptionRepository,
    "findAll"
  >;
  readonly stressTestCustomCrises: Pick<
    CustomStressCrisisRepository,
    "findAll"
  >;
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "findAll" | "insertMany"
  >;
  readonly retirementScenarios: Pick<RetirementScenarioRepository, "findAll">;
  readonly marketFundSheets: Pick<MarketFundSheetRepository, "findAll">;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "findAll"
  >;
}

function stripUserId<T extends { readonly userId: string }>(
  items: readonly T[],
): Array<Omit<T, "userId">> {
  return items.map(({ userId: _userId, ...rest }) => rest);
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

  async execute(userId: string): Promise<BackupFileV11Dto> {
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const catalogOptions = await ensureCatalogOptionsSeeded(
        repos.catalogOptions,
        userId,
        nowIso,
      );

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
        stressTestAssumptions,
        stressTestCustomCrises,
        retirementScenarios,
        marketFundSheets,
        marketFundMonthlyQuotes,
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
        repos.stressTestAssumptions.findAll(userId),
        repos.stressTestCustomCrises.findAll(userId),
        repos.retirementScenarios.findAll(userId),
        repos.marketFundSheets.findAll(userId),
        repos.marketFundMonthlyQuotes.findAll(userId),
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

      return parseOutputDto(BackupFileV11Schema, {
        schemaVersion: 11,
        exportedAt: nowIso,
        appVersion: this.appVersion,
        data: {
          settings: {
            currency: DEFAULT_CURRENCY,
            anomalyThresholdPct: updatedSettings.anomalyThresholdPct,
            anomalyAlertsEnabled: updatedSettings.anomalyAlertsEnabled,
          },
          catalogOptions: catalogOptions.map(
            ({
              userId: _userId,
              normalizedLabel: _normalizedLabel,
              ...rest
            }) => rest,
          ),
          accounts: stripUserId(accounts),
          monthlyFlows: stripUserId(monthlyFlows),
          vehicles: stripUserId(vehicles),
          valuations: stripUserId(valuations),
          transactions: stripUserId(transactions),
          goals: goals.map(({ userId: _userId, ...rest }) => ({
            ...rest,
            scopeIds: [...rest.scopeIds],
          })),
          analysisInstruments: stripUserId(analysisInstruments),
          instrumentAnnualReturns: stripUserId(instrumentAnnualReturns),
          instrumentMonthlyReturns: stripUserId(instrumentMonthlyReturns),
          watchlistInstruments: stripUserId(watchlistInstruments),
          watchlistLinks: stripUserId(watchlistLinks),
          watchlistTags: stripUserId(watchlistTags),
          watchlistAnnualReturns: stripUserId(watchlistAnnualReturns),
          watchlistMonthlyReturns: stripUserId(watchlistMonthlyReturns),
          bucketTargets: stripUserId(bucketTargets),
          instrumentXraySnapshots: stripUserId(instrumentXraySnapshots),
          instrumentDividendSnapshots: stripUserId(instrumentDividendSnapshots),
          stressTestAssumptions: stripUserId(stressTestAssumptions),
          stressTestCustomCrises: stripUserId(stressTestCustomCrises),
          retirementScenarios: retirementScenarios.map(
            ({ userId: _userId, events, ...rest }) => ({
              ...rest,
              events: events.map((event) => ({ ...event })),
            }),
          ),
          marketFundSheets: stripUserId(marketFundSheets),
          marketFundMonthlyQuotes: stripUserId(marketFundMonthlyQuotes),
        },
      });
    });
  }
}
