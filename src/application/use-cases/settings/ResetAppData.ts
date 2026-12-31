import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { createDefaultAppSettings } from "@/domain/entities/AppSettings";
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
import { buildDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import { DefaultBenchmarkSeed } from "@/domain/services/DefaultBenchmarkSeed";
import {
  ResetAppDataResponseSchema,
  type ResetAppDataResponseDto,
} from "@/shared/contracts/settings.contract";

export interface ResetAppDataRepositories {
  readonly accounts: Pick<AccountRepository, "deleteAllByUser">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "deleteAllByUser">;
  readonly vehicles: Pick<VehicleRepository, "deleteAllByUser">;
  readonly valuations: Pick<ValuationRepository, "deleteAllByUser">;
  readonly transactions: Pick<CapitalTransactionRepository, "deleteAllByUser">;
  readonly goals: Pick<AnnualGoalRepository, "deleteAllByUser">;
  readonly settings: Pick<AppSettingsRepository, "upsert">;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "deleteAllByUser"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistLinks: Pick<WatchlistLinkRepository, "deleteAllByUser">;
  readonly watchlistTags: Pick<WatchlistTagRepository, "deleteAllByUser">;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "deleteAllByUser"
  >;
  readonly bucketTargets: Pick<BucketTargetRepository, "deleteAllByUser">;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "deleteAllByUser"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "deleteAllByUser"
  >;
  readonly stressTestAssumptions: Pick<
    StressTestAssumptionRepository,
    "deleteAllByUser"
  >;
  readonly stressTestCustomCrises: Pick<
    CustomStressCrisisRepository,
    "deleteAllByUser"
  >;
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly retirementScenarios: Pick<
    RetirementScenarioRepository,
    "deleteAllByUser"
  >;
  readonly marketFundSheets: Pick<
    MarketFundSheetRepository,
    "deleteAllByUser"
  >;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "deleteAllByUser"
  >;
}

export class ResetAppDataUseCase {
  private readonly unitOfWork: UnitOfWork<ResetAppDataRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<ResetAppDataRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<ResetAppDataResponseDto> {
    const nowIso = this.clock.nowIso();
    const defaultSettings = createDefaultAppSettings(userId, nowIso);
    const benchmarkSeed = DefaultBenchmarkSeed.build({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    const watchlistBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
      userId,
      nowIso,
      generateId: () => crypto.randomUUID(),
    });
    const defaultCatalogOptions = buildDefaultCatalogOptions(userId, nowIso);

    await this.unitOfWork.run(async (repos) => {
      // Orden estricto de borrado por FKs: hijos -> padres (23 tablas de datos)
      await repos.marketFundMonthlyQuotes.deleteAllByUser(userId);
      await repos.marketFundSheets.deleteAllByUser(userId);
      await repos.retirementScenarios.deleteAllByUser(userId);
      await repos.stressTestCustomCrises.deleteAllByUser(userId);
      await repos.stressTestAssumptions.deleteAllByUser(userId);
      await repos.instrumentDividendSnapshots.deleteAllByUser(userId);
      await repos.instrumentXraySnapshots.deleteAllByUser(userId);
      await repos.bucketTargets.deleteAllByUser(userId);
      await repos.watchlistMonthlyReturns.deleteAllByUser(userId);
      await repos.watchlistAnnualReturns.deleteAllByUser(userId);
      await repos.watchlistTags.deleteAllByUser(userId);
      await repos.watchlistLinks.deleteAllByUser(userId);
      await repos.watchlistInstruments.deleteAllByUser(userId);
      await repos.instrumentMonthlyReturns.deleteAllByUser(userId);
      await repos.instrumentAnnualReturns.deleteAllByUser(userId);
      await repos.analysisInstruments.deleteAllByUser(userId);
      await repos.transactions.deleteAllByUser(userId);
      await repos.monthlyFlows.deleteAllByUser(userId);
      await repos.valuations.deleteAllByUser(userId);
      await repos.goals.deleteAllByUser(userId);
      await repos.accounts.deleteAllByUser(userId);
      await repos.vehicles.deleteAllByUser(userId);
      await repos.catalogOptions.deleteAllByUser(userId);

      // Restablecer app_settings, catálogos por defecto y re-sembrar MSCI World en Análisis y Watchlist
      await repos.settings.upsert(userId, defaultSettings);
      await repos.catalogOptions.insertMany(userId, defaultCatalogOptions);
      await repos.analysisInstruments.insertMany(userId, [
        benchmarkSeed.instrument,
      ]);
      await repos.instrumentAnnualReturns.insertMany(
        userId,
        benchmarkSeed.annualReturns,
      );
      await repos.watchlistInstruments.insertMany(userId, [
        watchlistBenchmarkSeed.instrument,
      ]);
      await repos.watchlistAnnualReturns.insertMany(
        userId,
        watchlistBenchmarkSeed.annualReturns,
      );
    });

    return parseOutputDto(ResetAppDataResponseSchema, { reset: true });
  }
}
