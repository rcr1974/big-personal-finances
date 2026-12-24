import {
  ArchiveAccountUseCase,
  CreateAccountUseCase,
  DeleteAccountUseCase,
  GetMonthlyFlowsHistoryUseCase,
  GetMonthlyFlowsUseCase,
  ListAccountsUseCase,
  UnarchiveAccountUseCase,
  UpdateAccountUseCase,
  UpsertMonthlyFlowUseCase,
  type UpsertMonthlyFlowRepositories,
} from "@/application/use-cases/accounts";
import {
  ImportBackupJsonUseCase,
  PreviewBackupImportUseCase,
} from "@/application/use-cases/backup";
import {
  BulkAssignBucketsUseCase,
  GetBucketsOverviewUseCase,
  UpdateBucketTargetsUseCase,
  type BulkAssignBucketsRepositories,
  type UpdateBucketTargetsRepositories,
} from "@/application/use-cases/buckets";
import {
  GetDashboardSnapshotUseCase,
} from "@/application/use-cases/dashboard";
import {
  CreateGoalUseCase,
  DeleteGoalUseCase,
  GetAnnualGoalsUseCase,
  UpdateGoalUseCase,
} from "@/application/use-cases/goals";
import {
  CreateAnalysisInstrumentUseCase,
  DeleteAnalysisInstrumentUseCase,
  DeleteAnnualReturnUseCase,
  DeleteMonthlyReturnUseCase,
  EnsureDefaultBenchmarkUseCase,
  GetInstrumentComparisonUseCase,
  GetInstrumentDetailUseCase,
  ImportInstrumentCsvUseCase,
  ListAnalysisInstrumentsUseCase,
  PreviewInstrumentCsvImportUseCase,
  UpdateAnalysisInstrumentUseCase,
  UpsertAnnualReturnsByYearUseCase,
  UpsertAnnualReturnsUseCase,
  UpsertMonthlyReturnsUseCase,
  type DeleteAnalysisInstrumentRepositories,
  type EnsureDefaultBenchmarkRepositories,
  type ImportInstrumentCsvRepositories,
  type UpsertAnnualReturnsByYearRepositories,
  type UpsertAnnualReturnsRepositories,
  type UpsertMonthlyReturnsRepositories,
} from "@/application/use-cases/instruments";
import {
  ApplyYahooHistoricalRangeUseCase,
  ApplyYahooMonthlyBatchUseCase,
  PreviewYahooHistoricalRangeUseCase,
  PreviewYahooMonthlyBatchUseCase,
  type ApplyYahooMonthlyBatchRepositories,
  type ApplyYahooRangeRepositories,
} from "@/application/use-cases/market-data";
import {
  CloseEmptyMonthUseCase,
  ExecuteMonthlyCloseUseCase,
  GetMonthlyCloseDraftUseCase,
  PreviewMonthlyCloseUseCase,
  SaveMonthlyCloseDraftUseCase,
  type CloseEmptyMonthRepositories,
  type ExecuteMonthlyCloseRepositories,
  type SaveMonthlyCloseDraftRepositories,
} from "@/application/use-cases/monthly-close";
import {
  ExportBackupJsonUseCase,
  GetSettingsUseCase,
  LoadDemoDataUseCase,
  ResetAppDataUseCase,
  UpdateSettingsUseCase,
} from "@/application/use-cases/settings";
import {
  DeleteTransactionUseCase,
  ListTransactionsUseCase,
  RecordTransactionUseCase,
  UpdateTransactionUseCase,
  type RecordTransactionRepositories,
} from "@/application/use-cases/transactions";
import {
  DeleteValuationUseCase,
  UpsertValuationUseCase,
  type DeleteValuationRepositories,
  type UpsertValuationRepositories,
} from "@/application/use-cases/valuations";
import {
  ArchiveVehicleUseCase,
  CreateVehicleUseCase,
  DeleteVehicleUseCase,
  GetPortfolioOverviewUseCase,
  GetVehicleDetailUseCase,
  ListVehiclesUseCase,
  UnarchiveVehicleUseCase,
  UpdateVehicleUseCase,
} from "@/application/use-cases/vehicles";
import {
  CopyWatchlistToAnalysisUseCase,
  CreateWatchlistInstrumentUseCase,
  DeleteWatchlistAnnualReturnUseCase,
  DeleteWatchlistInstrumentUseCase,
  DeleteWatchlistMonthlyReturnUseCase,
  EnsureWatchlistBenchmarkUseCase,
  GetWatchlistComparisonUseCase,
  GetWatchlistDetailUseCase,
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
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";
import { SystemClock } from "@/infrastructure/clock/SystemClock";
import { APP_VERSION } from "@/infrastructure/http/routes/health.routes";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { YahooFinanceMarketDataProvider } from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";
import {
  createDatabase,
  runMigrations,
  type AppDatabase,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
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

export interface CreateContainerOptions {
  readonly databaseUrl?: string;
  readonly clock?: Clock;
  readonly migrate?: boolean;
  readonly marketDataProvider?: MarketDataProvider;
}

export interface AccountsUseCases {
  readonly list: ListAccountsUseCase;
  readonly create: CreateAccountUseCase;
  readonly update: UpdateAccountUseCase;
  readonly archive: ArchiveAccountUseCase;
  readonly unarchive: UnarchiveAccountUseCase;
  readonly remove: DeleteAccountUseCase;
}

export interface VehiclesUseCases {
  readonly list: ListVehiclesUseCase;
  readonly create: CreateVehicleUseCase;
  readonly update: UpdateVehicleUseCase;
  readonly archive: ArchiveVehicleUseCase;
  readonly unarchive: UnarchiveVehicleUseCase;
  readonly remove: DeleteVehicleUseCase;
}

export interface TransactionsUseCases {
  readonly list: ListTransactionsUseCase;
  readonly record: RecordTransactionUseCase;
  readonly update: UpdateTransactionUseCase;
  readonly remove: DeleteTransactionUseCase;
}

export interface MonthlyFlowsUseCases {
  readonly getByMonth: GetMonthlyFlowsUseCase;
  readonly getHistory: GetMonthlyFlowsHistoryUseCase;
  readonly upsert: UpsertMonthlyFlowUseCase;
}

export interface ValuationsUseCases {
  readonly upsert: UpsertValuationUseCase;
  readonly remove: DeleteValuationUseCase;
}

export interface PortfolioUseCases {
  readonly getOverview: GetPortfolioOverviewUseCase;
  readonly getVehicleDetail: GetVehicleDetailUseCase;
}

export interface MonthlyCloseUseCases {
  readonly getDraft: GetMonthlyCloseDraftUseCase;
  readonly preview: PreviewMonthlyCloseUseCase;
  readonly saveDraft: SaveMonthlyCloseDraftUseCase;
  readonly execute: ExecuteMonthlyCloseUseCase;
  readonly closeEmpty: CloseEmptyMonthUseCase;
}

export interface GoalsUseCases {
  readonly getAnnual: GetAnnualGoalsUseCase;
  readonly create: CreateGoalUseCase;
  readonly update: UpdateGoalUseCase;
  readonly remove: DeleteGoalUseCase;
}

export interface DashboardUseCases {
  readonly getSnapshot: GetDashboardSnapshotUseCase;
}

export interface SettingsUseCases {
  readonly get: GetSettingsUseCase;
  readonly update: UpdateSettingsUseCase;
  readonly loadDemoData: LoadDemoDataUseCase;
  readonly resetAppData: ResetAppDataUseCase;
}

export interface BackupUseCases {
  readonly exportJson: ExportBackupJsonUseCase;
  readonly previewImport: PreviewBackupImportUseCase;
  readonly importJson: ImportBackupJsonUseCase;
}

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
  readonly upsertMonthlyReturns: UpsertMonthlyReturnsUseCase;
  readonly deleteMonthlyReturn: DeleteMonthlyReturnUseCase;
  readonly previewCsvImport: PreviewInstrumentCsvImportUseCase;
  readonly importCsv: ImportInstrumentCsvUseCase;
}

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
  readonly upsertMonthlyReturns: UpsertWatchlistMonthlyReturnsUseCase;
  readonly deleteMonthlyReturn: DeleteWatchlistMonthlyReturnUseCase;
  readonly previewCsvImport: PreviewWatchlistCsvImportUseCase;
  readonly importCsv: ImportWatchlistCsvUseCase;
  readonly copyToAnalysis: CopyWatchlistToAnalysisUseCase;
}

export interface BucketsUseCases {
  readonly getOverview: GetBucketsOverviewUseCase;
  readonly updateTargets: UpdateBucketTargetsUseCase;
  readonly bulkAssign: BulkAssignBucketsUseCase;
}

export interface MarketDataUseCases {
  readonly previewYahooRange: PreviewYahooHistoricalRangeUseCase;
  readonly applyYahooRange: ApplyYahooHistoricalRangeUseCase;
  readonly previewYahooMonthlyBatch: PreviewYahooMonthlyBatchUseCase;
  readonly applyYahooMonthlyBatch: ApplyYahooMonthlyBatchUseCase;
}

export interface AppRepositories {
  readonly accounts: AccountRepository;
  readonly monthlyFlows: MonthlyFlowRepository;
  readonly vehicles: VehicleRepository;
  readonly transactions: CapitalTransactionRepository;
  readonly valuations: ValuationRepository;
  readonly goals: AnnualGoalRepository;
  readonly appSettings: AppSettingsRepository;
  readonly analysisInstruments: AnalysisInstrumentRepository;
  readonly instrumentAnnualReturns: InstrumentAnnualReturnRepository;
  readonly instrumentMonthlyReturns: InstrumentMonthlyReturnRepository;
  readonly watchlistInstruments: WatchlistInstrumentRepository;
  readonly watchlistLinks: WatchlistLinkRepository;
  readonly watchlistTags: WatchlistTagRepository;
  readonly watchlistAnnualReturns: WatchlistAnnualReturnRepository;
  readonly watchlistMonthlyReturns: WatchlistMonthlyReturnRepository;
  readonly bucketTargets: BucketTargetRepository;
}

export interface AppUseCases {
  readonly accounts: AccountsUseCases;
  readonly monthlyFlows: MonthlyFlowsUseCases;
  readonly vehicles: VehiclesUseCases;
  readonly transactions: TransactionsUseCases;
  readonly valuations: ValuationsUseCases;
  readonly portfolio: PortfolioUseCases;
  readonly monthlyClose: MonthlyCloseUseCases;
  readonly goals: GoalsUseCases;
  readonly dashboard: DashboardUseCases;
  readonly settings: SettingsUseCases;
  readonly backup: BackupUseCases;
  readonly instruments: InstrumentsUseCases;
  readonly watchlist: WatchlistUseCases;
  readonly buckets: BucketsUseCases;
  readonly marketData: MarketDataUseCases;
}

export interface AppContainer {
  readonly db: AppDatabase;
  readonly connection: DatabaseConnection;
  readonly clock: Clock;
  readonly repositories: AppRepositories;
  readonly useCases: AppUseCases;
  close(): Promise<void>;
}

export async function createContainer(
  options: CreateContainerOptions = {},
): Promise<AppContainer> {
  const databaseUrl = options.databaseUrl ?? "file:data/finanzas.db";
  const clock = options.clock ?? new SystemClock();
  const marketDataProvider: MarketDataProvider =
    options.marketDataProvider ??
    (process.env.CIERRE_FAKE_MARKET_DATA === "true"
      ? new FakeMarketDataProvider()
      : new YahooFinanceMarketDataProvider());
  const connection = await createDatabase(databaseUrl);

  if (options.migrate ?? true) {
    await runMigrations(connection.db);
  }

  const accountRepository = new DrizzleAccountRepository(connection.db);
  const monthlyFlowRepository = new DrizzleMonthlyFlowRepository(connection.db);
  const vehicleRepository = new DrizzleVehicleRepository(connection.db);
  const transactionRepository = new DrizzleCapitalTransactionRepository(
    connection.db,
  );
  const valuationRepository = new DrizzleValuationRepository(connection.db);
  const annualGoalRepository = new DrizzleAnnualGoalRepository(connection.db);
  const appSettingsRepository = new DrizzleAppSettingsRepository(connection.db);
  const analysisInstrumentRepository = new DrizzleAnalysisInstrumentRepository(
    connection.db,
  );
  const instrumentAnnualReturnRepository =
    new DrizzleInstrumentAnnualReturnRepository(connection.db);
  const instrumentMonthlyReturnRepository =
    new DrizzleInstrumentMonthlyReturnRepository(connection.db);
  const watchlistInstrumentRepository =
    new DrizzleWatchlistInstrumentRepository(connection.db);
  const watchlistLinkRepository = new DrizzleWatchlistLinkRepository(
    connection.db,
  );
  const watchlistTagRepository = new DrizzleWatchlistTagRepository(
    connection.db,
  );
  const watchlistAnnualReturnRepository =
    new DrizzleWatchlistAnnualReturnRepository(connection.db);
  const watchlistMonthlyReturnRepository =
    new DrizzleWatchlistMonthlyReturnRepository(connection.db);
  const bucketTargetRepository = new DrizzleBucketTargetRepository(
    connection.db,
  );

  const transactionUnitOfWork =
    new DrizzleUnitOfWork<RecordTransactionRepositories>(connection.db, (tx) => ({
      accounts: new DrizzleAccountRepository(tx),
      vehicles: new DrizzleVehicleRepository(tx),
      transactions: new DrizzleCapitalTransactionRepository(tx),
      valuations: new DrizzleValuationRepository(tx),
    }));

  const monthlyFlowUnitOfWork =
    new DrizzleUnitOfWork<UpsertMonthlyFlowRepositories>(connection.db, (tx) => ({
      accounts: new DrizzleAccountRepository(tx),
      monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
      transactions: new DrizzleCapitalTransactionRepository(tx),
    }));

  const valuationUnitOfWork = new DrizzleUnitOfWork<
    UpsertValuationRepositories & DeleteValuationRepositories
  >(connection.db, (tx) => ({
    vehicles: new DrizzleVehicleRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
  }));

  const monthlyCloseUnitOfWork = new DrizzleUnitOfWork<
    SaveMonthlyCloseDraftRepositories &
      ExecuteMonthlyCloseRepositories &
      CloseEmptyMonthRepositories
  >(connection.db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
    transactions: new DrizzleCapitalTransactionRepository(tx),
    appSettings: new DrizzleAppSettingsRepository(tx),
  }));

  const settingsUnitOfWork = new DrizzleUnitOfWork<TransactionalRepositories>(
    connection.db,
    (tx) => ({
      accounts: new DrizzleAccountRepository(tx),
      monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
      vehicles: new DrizzleVehicleRepository(tx),
      valuations: new DrizzleValuationRepository(tx),
      transactions: new DrizzleCapitalTransactionRepository(tx),
      goals: new DrizzleAnnualGoalRepository(tx),
      settings: new DrizzleAppSettingsRepository(tx),
      analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
      instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
      instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(
        tx,
      ),
      watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
      watchlistLinks: new DrizzleWatchlistLinkRepository(tx),
      watchlistTags: new DrizzleWatchlistTagRepository(tx),
      watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
      watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
      bucketTargets: new DrizzleBucketTargetRepository(tx),
    }),
  );

  const bucketsUnitOfWork = new DrizzleUnitOfWork<
    UpdateBucketTargetsRepositories & BulkAssignBucketsRepositories
  >(connection.db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    bucketTargets: new DrizzleBucketTargetRepository(tx),
  }));

  const watchlistUnitOfWork = new DrizzleUnitOfWork<
    EnsureWatchlistBenchmarkRepositories &
      CreateWatchlistInstrumentRepositories &
      UpdateWatchlistInstrumentRepositories &
      DeleteWatchlistInstrumentRepositories &
      UpsertWatchlistAnnualReturnsRepositories &
      UpsertWatchlistAnnualReturnsByYearRepositories &
      UpsertWatchlistMonthlyReturnsRepositories &
      ImportWatchlistCsvRepositories &
      CopyWatchlistToAnalysisRepositories
  >(connection.db, (tx) => ({
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistLinks: new DrizzleWatchlistLinkRepository(tx),
    watchlistTags: new DrizzleWatchlistTagRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
  }));

  const instrumentsUnitOfWork = new DrizzleUnitOfWork<
    EnsureDefaultBenchmarkRepositories &
      DeleteAnalysisInstrumentRepositories &
      UpsertAnnualReturnsRepositories &
      UpsertAnnualReturnsByYearRepositories &
      UpsertMonthlyReturnsRepositories &
      ImportInstrumentCsvRepositories
  >(connection.db, (tx) => ({
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
  }));

  const marketDataUnitOfWork = new DrizzleUnitOfWork<
    ApplyYahooRangeRepositories & ApplyYahooMonthlyBatchRepositories
  >(connection.db, (tx) => ({
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
  }));

  const ensureDefaultBenchmarkUseCase = new EnsureDefaultBenchmarkUseCase(
    instrumentsUnitOfWork,
    clock,
  );

  const ensureWatchlistBenchmarkUseCase = new EnsureWatchlistBenchmarkUseCase(
    watchlistUnitOfWork,
    clock,
  );

  const repositories: AppRepositories = {
    accounts: accountRepository,
    monthlyFlows: monthlyFlowRepository,
    vehicles: vehicleRepository,
    transactions: transactionRepository,
    valuations: valuationRepository,
    goals: annualGoalRepository,
    appSettings: appSettingsRepository,
    analysisInstruments: analysisInstrumentRepository,
    instrumentAnnualReturns: instrumentAnnualReturnRepository,
    instrumentMonthlyReturns: instrumentMonthlyReturnRepository,
    watchlistInstruments: watchlistInstrumentRepository,
    watchlistLinks: watchlistLinkRepository,
    watchlistTags: watchlistTagRepository,
    watchlistAnnualReturns: watchlistAnnualReturnRepository,
    watchlistMonthlyReturns: watchlistMonthlyReturnRepository,
    bucketTargets: bucketTargetRepository,
  };

  const useCases: AppUseCases = {
    accounts: {
      list: new ListAccountsUseCase(accountRepository),
      create: new CreateAccountUseCase(accountRepository, clock),
      update: new UpdateAccountUseCase(accountRepository, clock),
      archive: new ArchiveAccountUseCase(accountRepository, clock),
      unarchive: new UnarchiveAccountUseCase(accountRepository, clock),
      remove: new DeleteAccountUseCase(accountRepository),
    },
    monthlyFlows: {
      getByMonth: new GetMonthlyFlowsUseCase(
        accountRepository,
        monthlyFlowRepository,
        transactionRepository,
      ),
      getHistory: new GetMonthlyFlowsHistoryUseCase(
        monthlyFlowRepository,
        clock,
      ),
      upsert: new UpsertMonthlyFlowUseCase(monthlyFlowUnitOfWork, clock),
    },
    vehicles: {
      list: new ListVehiclesUseCase(vehicleRepository),
      create: new CreateVehicleUseCase(vehicleRepository, clock),
      update: new UpdateVehicleUseCase(vehicleRepository, clock),
      archive: new ArchiveVehicleUseCase(vehicleRepository, clock),
      unarchive: new UnarchiveVehicleUseCase(vehicleRepository, clock),
      remove: new DeleteVehicleUseCase(vehicleRepository),
    },
    transactions: {
      list: new ListTransactionsUseCase(transactionRepository),
      record: new RecordTransactionUseCase(transactionUnitOfWork, clock),
      update: new UpdateTransactionUseCase(
        transactionRepository,
        accountRepository,
        vehicleRepository,
      ),
      remove: new DeleteTransactionUseCase(transactionRepository),
    },
    valuations: {
      upsert: new UpsertValuationUseCase(valuationUnitOfWork, clock),
      remove: new DeleteValuationUseCase(valuationUnitOfWork, clock),
    },
    portfolio: {
      getOverview: new GetPortfolioOverviewUseCase(
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
      getVehicleDetail: new GetVehicleDetailUseCase(
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
    },
    monthlyClose: {
      getDraft: new GetMonthlyCloseDraftUseCase(
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
      preview: new PreviewMonthlyCloseUseCase(
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        appSettingsRepository,
        clock,
      ),
      saveDraft: new SaveMonthlyCloseDraftUseCase(
        monthlyCloseUnitOfWork,
        clock,
      ),
      execute: new ExecuteMonthlyCloseUseCase(monthlyCloseUnitOfWork, clock),
      closeEmpty: new CloseEmptyMonthUseCase(monthlyCloseUnitOfWork, clock),
    },
    goals: {
      getAnnual: new GetAnnualGoalsUseCase(
        annualGoalRepository,
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
      create: new CreateGoalUseCase(
        annualGoalRepository,
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
      update: new UpdateGoalUseCase(
        annualGoalRepository,
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        clock,
      ),
      remove: new DeleteGoalUseCase(annualGoalRepository),
    },
    dashboard: {
      getSnapshot: new GetDashboardSnapshotUseCase(
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        annualGoalRepository,
        clock,
      ),
    },
    settings: {
      get: new GetSettingsUseCase(appSettingsRepository, clock),
      update: new UpdateSettingsUseCase(appSettingsRepository, clock),
      loadDemoData: new LoadDemoDataUseCase(settingsUnitOfWork, clock),
      resetAppData: new ResetAppDataUseCase(settingsUnitOfWork, clock),
    },
    backup: {
      exportJson: new ExportBackupJsonUseCase(
        settingsUnitOfWork,
        clock,
        APP_VERSION,
      ),
      previewImport: new PreviewBackupImportUseCase({
        accounts: accountRepository,
        monthlyFlows: monthlyFlowRepository,
        vehicles: vehicleRepository,
        valuations: valuationRepository,
        transactions: transactionRepository,
        goals: annualGoalRepository,
        analysisInstruments: analysisInstrumentRepository,
        instrumentAnnualReturns: instrumentAnnualReturnRepository,
        instrumentMonthlyReturns: instrumentMonthlyReturnRepository,
        watchlistInstruments: watchlistInstrumentRepository,
        watchlistLinks: watchlistLinkRepository,
        watchlistTags: watchlistTagRepository,
        watchlistAnnualReturns: watchlistAnnualReturnRepository,
        watchlistMonthlyReturns: watchlistMonthlyReturnRepository,
        bucketTargets: bucketTargetRepository,
      }),
      importJson: new ImportBackupJsonUseCase(settingsUnitOfWork, clock),
    },
    instruments: {
      ensureDefaultBenchmark: ensureDefaultBenchmarkUseCase,
      list: new ListAnalysisInstrumentsUseCase(
        ensureDefaultBenchmarkUseCase,
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
        vehicleRepository,
      ),
      create: new CreateAnalysisInstrumentUseCase(
        analysisInstrumentRepository,
        vehicleRepository,
        clock,
      ),
      update: new UpdateAnalysisInstrumentUseCase(
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
        vehicleRepository,
        clock,
      ),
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
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
      ),
      getComparison: new GetInstrumentComparisonUseCase(
        ensureDefaultBenchmarkUseCase,
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
        vehicleRepository,
      ),
      getDetail: new GetInstrumentDetailUseCase(
        ensureDefaultBenchmarkUseCase,
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
        vehicleRepository,
      ),
      upsertMonthlyReturns: new UpsertMonthlyReturnsUseCase(
        instrumentsUnitOfWork,
        clock,
      ),
      deleteMonthlyReturn: new DeleteMonthlyReturnUseCase(
        analysisInstrumentRepository,
        instrumentMonthlyReturnRepository,
      ),
      previewCsvImport: new PreviewInstrumentCsvImportUseCase(
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
      ),
      importCsv: new ImportInstrumentCsvUseCase(instrumentsUnitOfWork, clock),
    },
    watchlist: {
      ensureBenchmark: ensureWatchlistBenchmarkUseCase,
      list: new ListWatchlistInstrumentsUseCase(
        ensureWatchlistBenchmarkUseCase,
        watchlistInstrumentRepository,
        watchlistLinkRepository,
        watchlistTagRepository,
        watchlistAnnualReturnRepository,
        watchlistMonthlyReturnRepository,
        vehicleRepository,
      ),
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
        watchlistInstrumentRepository,
        watchlistAnnualReturnRepository,
      ),
      getComparison: new GetWatchlistComparisonUseCase(
        ensureWatchlistBenchmarkUseCase,
        watchlistInstrumentRepository,
        watchlistLinkRepository,
        watchlistTagRepository,
        watchlistAnnualReturnRepository,
        watchlistMonthlyReturnRepository,
        vehicleRepository,
      ),
      getDetail: new GetWatchlistDetailUseCase(
        ensureWatchlistBenchmarkUseCase,
        watchlistInstrumentRepository,
        watchlistLinkRepository,
        watchlistTagRepository,
        watchlistAnnualReturnRepository,
        watchlistMonthlyReturnRepository,
        vehicleRepository,
      ),
      upsertMonthlyReturns: new UpsertWatchlistMonthlyReturnsUseCase(
        watchlistUnitOfWork,
        clock,
      ),
      deleteMonthlyReturn: new DeleteWatchlistMonthlyReturnUseCase(
        watchlistInstrumentRepository,
        watchlistMonthlyReturnRepository,
      ),
      previewCsvImport: new PreviewWatchlistCsvImportUseCase(
        watchlistInstrumentRepository,
        watchlistAnnualReturnRepository,
        watchlistMonthlyReturnRepository,
      ),
      importCsv: new ImportWatchlistCsvUseCase(watchlistUnitOfWork, clock),
      copyToAnalysis: new CopyWatchlistToAnalysisUseCase(
        watchlistUnitOfWork,
        clock,
      ),
    },
    buckets: {
      getOverview: new GetBucketsOverviewUseCase(
        accountRepository,
        monthlyFlowRepository,
        vehicleRepository,
        valuationRepository,
        transactionRepository,
        bucketTargetRepository,
        clock,
      ),
      updateTargets: new UpdateBucketTargetsUseCase(bucketsUnitOfWork, clock),
      bulkAssign: new BulkAssignBucketsUseCase(bucketsUnitOfWork, clock),
    },
    marketData: {
      previewYahooRange: new PreviewYahooHistoricalRangeUseCase(
        analysisInstrumentRepository,
        instrumentAnnualReturnRepository,
        instrumentMonthlyReturnRepository,
        watchlistInstrumentRepository,
        watchlistAnnualReturnRepository,
        watchlistMonthlyReturnRepository,
        marketDataProvider,
        clock,
      ),
      applyYahooRange: new ApplyYahooHistoricalRangeUseCase(
        marketDataUnitOfWork,
        clock,
      ),
      previewYahooMonthlyBatch: new PreviewYahooMonthlyBatchUseCase(
        analysisInstrumentRepository,
        instrumentMonthlyReturnRepository,
        watchlistInstrumentRepository,
        watchlistMonthlyReturnRepository,
        marketDataProvider,
        clock,
      ),
      applyYahooMonthlyBatch: new ApplyYahooMonthlyBatchUseCase(
        marketDataUnitOfWork,
        clock,
      ),
    },
  };

  return {
    db: connection.db,
    connection,
    clock,
    repositories,
    useCases,
    async close(): Promise<void> {
      await connection.close();
    },
  };
}
