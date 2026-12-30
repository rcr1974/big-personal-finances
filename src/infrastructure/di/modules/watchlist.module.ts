import {
  GetInstrumentDividendsUseCase,
  GetInstrumentXRayUseCase,
  GetXRayOverlapUseCase,
  SaveManualXRayCompositionUseCase,
  type SaveManualXRayCompositionRepositories,
} from "@/application/use-cases/enrichment";
import {
  CopyWatchlistToAnalysisUseCase,
  CreateWatchlistInstrumentUseCase,
  DeleteWatchlistAnnualReturnUseCase,
  DeleteWatchlistInstrumentUseCase,
  DeleteWatchlistMonthlyReturnUseCase,
  EnsureWatchlistBenchmarkUseCase,
  GetWatchlistComparisonUseCase,
  GetWatchlistDetailAnalyticsUseCase,
  GetWatchlistDetailUseCase,
  GetWatchlistQuantitativeAnalyticsUseCase,
  ImportWatchlistCsvUseCase,
  ListWatchlistInstrumentsUseCase,
  PreviewWatchlistCsvImportUseCase,
  UpdateWatchlistInstrumentUseCase,
  UpsertWatchlistAnnualReturnsByYearUseCase,
  UpsertWatchlistAnnualReturnsUseCase,
  UpsertWatchlistMonthlyReturnsUseCase,
  type CopyWatchlistToAnalysisRepositories,
  type CreateWatchlistInstrumentRepositories,
  type DeleteWatchlistInstrumentRepositories,
  type EnsureWatchlistBenchmarkRepositories,
  type ImportWatchlistCsvRepositories,
  type UpdateWatchlistInstrumentRepositories,
  type UpsertWatchlistAnnualReturnsByYearRepositories,
  type UpsertWatchlistAnnualReturnsRepositories,
  type UpsertWatchlistMonthlyReturnsRepositories,
} from "@/application/use-cases/watchlist";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface WatchlistUseCases {
  readonly ensureBenchmark: EnsureWatchlistBenchmarkUseCase;
  readonly list: ListWatchlistInstrumentsUseCase;
  readonly create: CreateWatchlistInstrumentUseCase;
  readonly update: UpdateWatchlistInstrumentUseCase;
  readonly remove: DeleteWatchlistInstrumentUseCase;
  readonly upsertAnnualReturns: UpsertWatchlistAnnualReturnsUseCase;
  readonly upsertAnnualReturnsByYear: UpsertWatchlistAnnualReturnsByYearUseCase;
  readonly deleteAnnualReturn: DeleteWatchlistAnnualReturnUseCase;
  readonly getComparison: GetWatchlistComparisonUseCase;
  readonly getDetail: GetWatchlistDetailUseCase;
  readonly getQuantitativeAnalytics: GetWatchlistQuantitativeAnalyticsUseCase;
  readonly getDetailAnalytics: GetWatchlistDetailAnalyticsUseCase;
  readonly upsertMonthlyReturns: UpsertWatchlistMonthlyReturnsUseCase;
  readonly deleteMonthlyReturn: DeleteWatchlistMonthlyReturnUseCase;
  readonly previewCsvImport: PreviewWatchlistCsvImportUseCase;
  readonly importCsv: ImportWatchlistCsvUseCase;
  readonly copyToAnalysis: CopyWatchlistToAnalysisUseCase;
  readonly getXRay: GetInstrumentXRayUseCase;
  readonly saveXRay: SaveManualXRayCompositionUseCase;
  readonly getXRayOverlap: GetXRayOverlapUseCase;
  readonly getDividends: GetInstrumentDividendsUseCase;
}

export interface WatchlistModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "analysisInstruments"
    | "watchlistInstruments"
    | "watchlistLinks"
    | "watchlistTags"
    | "watchlistAnnualReturns"
    | "watchlistMonthlyReturns"
    | "instrumentXraySnapshots"
    | "instrumentDividendSnapshots"
    | "vehicles"
  >;
}

type WatchlistUnitOfWorkRepositories = EnsureWatchlistBenchmarkRepositories &
  CreateWatchlistInstrumentRepositories &
  UpdateWatchlistInstrumentRepositories &
  DeleteWatchlistInstrumentRepositories &
  UpsertWatchlistAnnualReturnsRepositories &
  UpsertWatchlistAnnualReturnsByYearRepositories &
  UpsertWatchlistMonthlyReturnsRepositories &
  ImportWatchlistCsvRepositories &
  CopyWatchlistToAnalysisRepositories &
  SaveManualXRayCompositionRepositories;

function createWatchlistUnitOfWork(
  db: AppDatabase,
): DrizzleUnitOfWork<WatchlistUnitOfWorkRepositories> {
  return new DrizzleUnitOfWork<WatchlistUnitOfWorkRepositories>(db, (tx) => ({
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistLinks: new DrizzleWatchlistLinkRepository(tx),
    watchlistTags: new DrizzleWatchlistTagRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(tx),
    instrumentDividendSnapshots:
      new DrizzleInstrumentDividendSnapshotRepository(tx),
    catalogOptions: new DrizzleCatalogOptionRepository(tx),
  }));
}

export function createWatchlistModule(
  deps: WatchlistModuleDeps,
): WatchlistUseCases {
  const { db, clock, repos } = deps;
  const watchlistUnitOfWork = createWatchlistUnitOfWork(db);
  const ensureBenchmark = new EnsureWatchlistBenchmarkUseCase(
    watchlistUnitOfWork,
    clock,
  );

  const watchlistReadDeps = {
    ensureWatchlistBenchmark: ensureBenchmark,
    instrumentRepository: repos.watchlistInstruments,
    linkRepository: repos.watchlistLinks,
    tagRepository: repos.watchlistTags,
    annualReturnRepository: repos.watchlistAnnualReturns,
    monthlyReturnRepository: repos.watchlistMonthlyReturns,
    vehicleRepository: repos.vehicles,
  };

  return {
    ensureBenchmark,
    list: new ListWatchlistInstrumentsUseCase(watchlistReadDeps),
    create: new CreateWatchlistInstrumentUseCase(watchlistUnitOfWork, clock),
    update: new UpdateWatchlistInstrumentUseCase(watchlistUnitOfWork, clock),
    remove: new DeleteWatchlistInstrumentUseCase(watchlistUnitOfWork),
    upsertAnnualReturns: new UpsertWatchlistAnnualReturnsUseCase(
      watchlistUnitOfWork,
      clock,
    ),
    upsertAnnualReturnsByYear: new UpsertWatchlistAnnualReturnsByYearUseCase(
      watchlistUnitOfWork,
      clock,
    ),
    deleteAnnualReturn: new DeleteWatchlistAnnualReturnUseCase(
      repos.watchlistInstruments,
      repos.watchlistAnnualReturns,
    ),
    getComparison: new GetWatchlistComparisonUseCase(watchlistReadDeps),
    getDetail: new GetWatchlistDetailUseCase(watchlistReadDeps),
    getQuantitativeAnalytics: new GetWatchlistQuantitativeAnalyticsUseCase({
      ensureWatchlistBenchmark: ensureBenchmark,
      instrumentRepository: repos.watchlistInstruments,
      tagRepository: repos.watchlistTags,
      monthlyReturnRepository: repos.watchlistMonthlyReturns,
      vehicleRepository: repos.vehicles,
    }),
    getDetailAnalytics: new GetWatchlistDetailAnalyticsUseCase({
      ensureWatchlistBenchmark: ensureBenchmark,
      instrumentRepository: repos.watchlistInstruments,
      monthlyReturnRepository: repos.watchlistMonthlyReturns,
    }),
    upsertMonthlyReturns: new UpsertWatchlistMonthlyReturnsUseCase(
      watchlistUnitOfWork,
      clock,
    ),
    deleteMonthlyReturn: new DeleteWatchlistMonthlyReturnUseCase(
      repos.watchlistInstruments,
      repos.watchlistMonthlyReturns,
    ),
    previewCsvImport: new PreviewWatchlistCsvImportUseCase(
      repos.watchlistInstruments,
      repos.watchlistAnnualReturns,
      repos.watchlistMonthlyReturns,
    ),
    importCsv: new ImportWatchlistCsvUseCase(watchlistUnitOfWork, clock),
    copyToAnalysis: new CopyWatchlistToAnalysisUseCase(
      watchlistUnitOfWork,
      clock,
    ),
    getXRay: new GetInstrumentXRayUseCase({
      vehicles: repos.vehicles,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
    }),
    saveXRay: new SaveManualXRayCompositionUseCase({
      unitOfWork: watchlistUnitOfWork,
      clock,
    }),
    getXRayOverlap: new GetXRayOverlapUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
      clock,
    }),
    getDividends: new GetInstrumentDividendsUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentDividendSnapshots: repos.instrumentDividendSnapshots,
      clock,
    }),
  };
}
