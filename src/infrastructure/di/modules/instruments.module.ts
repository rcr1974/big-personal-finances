import {
  GetInstrumentDividendsUseCase,
  GetInstrumentXRayUseCase,
  GetXRayOverlapUseCase,
  ListKnownXRayHoldingsUseCase,
  SaveManualXRayCompositionUseCase,
  type SaveManualXRayCompositionRepositories,
} from "@/application/use-cases/enrichment";
import {
  CreateAnalysisInstrumentUseCase,
  DeleteAnalysisInstrumentUseCase,
  DeleteAnnualReturnUseCase,
  DeleteMonthlyReturnUseCase,
  EnsureDefaultBenchmarkUseCase,
  GetInstrumentComparisonUseCase,
  GetInstrumentDetailAnalyticsUseCase,
  GetInstrumentDetailUseCase,
  GetInstrumentQuantitativeAnalyticsUseCase,
  ImportInstrumentCsvUseCase,
  ListAnalysisInstrumentsUseCase,
  PreviewInstrumentCsvImportUseCase,
  UpdateAnalysisInstrumentUseCase,
  UpsertAnnualReturnsByYearUseCase,
  UpsertAnnualReturnsUseCase,
  UpsertMonthlyReturnsUseCase,
  type CreateAnalysisInstrumentRepositories,
  type DeleteAnalysisInstrumentRepositories,
  type EnsureDefaultBenchmarkRepositories,
  type ImportInstrumentCsvRepositories,
  type UpdateAnalysisInstrumentRepositories,
  type UpsertAnnualReturnsByYearRepositories,
  type UpsertAnnualReturnsRepositories,
  type UpsertMonthlyReturnsRepositories,
} from "@/application/use-cases/instruments";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface InstrumentsUseCases {
  readonly ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase;
  readonly list: ListAnalysisInstrumentsUseCase;
  readonly create: CreateAnalysisInstrumentUseCase;
  readonly update: UpdateAnalysisInstrumentUseCase;
  readonly remove: DeleteAnalysisInstrumentUseCase;
  readonly upsertAnnualReturns: UpsertAnnualReturnsUseCase;
  readonly upsertAnnualReturnsByYear: UpsertAnnualReturnsByYearUseCase;
  readonly deleteAnnualReturn: DeleteAnnualReturnUseCase;
  readonly getComparison: GetInstrumentComparisonUseCase;
  readonly getDetail: GetInstrumentDetailUseCase;
  readonly getQuantitativeAnalytics: GetInstrumentQuantitativeAnalyticsUseCase;
  readonly getDetailAnalytics: GetInstrumentDetailAnalyticsUseCase;
  readonly upsertMonthlyReturns: UpsertMonthlyReturnsUseCase;
  readonly deleteMonthlyReturn: DeleteMonthlyReturnUseCase;
  readonly previewCsvImport: PreviewInstrumentCsvImportUseCase;
  readonly importCsv: ImportInstrumentCsvUseCase;
  readonly getXRay: GetInstrumentXRayUseCase;
  readonly saveXRay: SaveManualXRayCompositionUseCase;
  readonly listKnownXRayHoldings: ListKnownXRayHoldingsUseCase;
  readonly getXRayOverlap: GetXRayOverlapUseCase;
  readonly getDividends: GetInstrumentDividendsUseCase;
}

export interface InstrumentsModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "analysisInstruments"
    | "instrumentAnnualReturns"
    | "instrumentMonthlyReturns"
    | "watchlistInstruments"
    | "instrumentXraySnapshots"
    | "instrumentDividendSnapshots"
    | "vehicles"
    | "valuations"
  >;
}

type InstrumentsUnitOfWorkRepositories = EnsureDefaultBenchmarkRepositories &
  CreateAnalysisInstrumentRepositories &
  UpdateAnalysisInstrumentRepositories &
  DeleteAnalysisInstrumentRepositories &
  UpsertAnnualReturnsRepositories &
  UpsertAnnualReturnsByYearRepositories &
  UpsertMonthlyReturnsRepositories &
  ImportInstrumentCsvRepositories &
  SaveManualXRayCompositionRepositories;

function createInstrumentsUnitOfWork(
  db: AppDatabase,
): DrizzleUnitOfWork<InstrumentsUnitOfWorkRepositories> {
  return new DrizzleUnitOfWork<InstrumentsUnitOfWorkRepositories>(db, (tx) => ({
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    catalogOptions: new DrizzleCatalogOptionRepository(tx),
  }));
}

export function createInstrumentsModule(
  deps: InstrumentsModuleDeps,
): InstrumentsUseCases {
  const { db, clock, repos } = deps;
  const instrumentsUnitOfWork = createInstrumentsUnitOfWork(db);
  const ensureDefaultBenchmark = new EnsureDefaultBenchmarkUseCase(
    instrumentsUnitOfWork,
    clock,
  );

  return {
    ensureDefaultBenchmark,
    list: new ListAnalysisInstrumentsUseCase(
      ensureDefaultBenchmark,
      repos.analysisInstruments,
      repos.instrumentAnnualReturns,
      repos.instrumentMonthlyReturns,
      repos.vehicles,
    ),
    create: new CreateAnalysisInstrumentUseCase(instrumentsUnitOfWork, clock),
    update: new UpdateAnalysisInstrumentUseCase(instrumentsUnitOfWork, clock),
    remove: new DeleteAnalysisInstrumentUseCase(instrumentsUnitOfWork),
    upsertAnnualReturns: new UpsertAnnualReturnsUseCase(
      instrumentsUnitOfWork,
      clock,
    ),
    upsertAnnualReturnsByYear: new UpsertAnnualReturnsByYearUseCase(
      instrumentsUnitOfWork,
      clock,
    ),
    deleteAnnualReturn: new DeleteAnnualReturnUseCase(
      repos.analysisInstruments,
      repos.instrumentAnnualReturns,
    ),
    getComparison: new GetInstrumentComparisonUseCase(
      ensureDefaultBenchmark,
      repos.analysisInstruments,
      repos.instrumentAnnualReturns,
      repos.instrumentMonthlyReturns,
      repos.vehicles,
    ),
    getDetail: new GetInstrumentDetailUseCase(
      ensureDefaultBenchmark,
      repos.analysisInstruments,
      repos.instrumentAnnualReturns,
      repos.instrumentMonthlyReturns,
      repos.vehicles,
    ),
    getQuantitativeAnalytics: new GetInstrumentQuantitativeAnalyticsUseCase({
      ensureDefaultBenchmark,
      instrumentRepository: repos.analysisInstruments,
      monthlyReturnRepository: repos.instrumentMonthlyReturns,
    }),
    getDetailAnalytics: new GetInstrumentDetailAnalyticsUseCase({
      ensureDefaultBenchmark,
      instrumentRepository: repos.analysisInstruments,
      monthlyReturnRepository: repos.instrumentMonthlyReturns,
    }),
    upsertMonthlyReturns: new UpsertMonthlyReturnsUseCase(
      instrumentsUnitOfWork,
      clock,
    ),
    deleteMonthlyReturn: new DeleteMonthlyReturnUseCase(
      repos.analysisInstruments,
      repos.instrumentMonthlyReturns,
    ),
    previewCsvImport: new PreviewInstrumentCsvImportUseCase(
      repos.analysisInstruments,
      repos.instrumentAnnualReturns,
      repos.instrumentMonthlyReturns,
    ),
    importCsv: new ImportInstrumentCsvUseCase(instrumentsUnitOfWork, clock),
    getXRay: new GetInstrumentXRayUseCase({
      vehicles: repos.vehicles,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
    }),
    saveXRay: new SaveManualXRayCompositionUseCase({
      unitOfWork: instrumentsUnitOfWork,
      clock,
    }),
    listKnownXRayHoldings: new ListKnownXRayHoldingsUseCase({
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
    }),
    getXRayOverlap: new GetXRayOverlapUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
      vehicles: repos.vehicles,
      valuations: repos.valuations,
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
