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
import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";
import type {
  AppDatabase,
  DbTransaction,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleCustomStressCrisisRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCustomStressCrisisRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleMarketFundMonthlyQuoteRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMarketFundMonthlyQuoteRepository";
import { DrizzleMarketFundSheetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMarketFundSheetRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleRetirementScenarioRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleRetirementScenarioRepository";
import { DrizzleStressTestAssumptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleStressTestAssumptionRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistLinkRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistLinkRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleWatchlistTagRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistTagRepository";

export interface AppRepositories {
  readonly accounts: AccountRepository;
  readonly monthlyFlows: MonthlyFlowRepository;
  readonly vehicles: VehicleRepository;
  readonly transactions: CapitalTransactionRepository;
  readonly valuations: ValuationRepository;
  readonly goals: AnnualGoalRepository;
  readonly appSettings: AppSettingsRepository;
  readonly catalogOptions: CatalogOptionRepository;
  readonly analysisInstruments: AnalysisInstrumentRepository;
  readonly instrumentAnnualReturns: InstrumentAnnualReturnRepository;
  readonly instrumentMonthlyReturns: InstrumentMonthlyReturnRepository;
  readonly watchlistInstruments: WatchlistInstrumentRepository;
  readonly watchlistLinks: WatchlistLinkRepository;
  readonly watchlistTags: WatchlistTagRepository;
  readonly watchlistAnnualReturns: WatchlistAnnualReturnRepository;
  readonly watchlistMonthlyReturns: WatchlistMonthlyReturnRepository;
  readonly bucketTargets: BucketTargetRepository;
  readonly instrumentXraySnapshots: InstrumentXRaySnapshotRepository;
  readonly instrumentDividendSnapshots: InstrumentDividendSnapshotRepository;
  readonly stressTestAssumptions: StressTestAssumptionRepository;
  readonly stressTestCustomCrises: CustomStressCrisisRepository;
  readonly retirementScenarios: RetirementScenarioRepository;
  readonly marketFundSheets: MarketFundSheetRepository;
  readonly marketFundMonthlyQuotes: MarketFundMonthlyQuoteRepository;
}

export function createRepositories(db: AppDatabase): AppRepositories {
  return {
    accounts: new DrizzleAccountRepository(db),
    monthlyFlows: new DrizzleMonthlyFlowRepository(db),
    vehicles: new DrizzleVehicleRepository(db),
    transactions: new DrizzleCapitalTransactionRepository(db),
    valuations: new DrizzleValuationRepository(db),
    goals: new DrizzleAnnualGoalRepository(db),
    appSettings: new DrizzleAppSettingsRepository(db),
    catalogOptions: new DrizzleCatalogOptionRepository(db),
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(db),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(db),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(db),
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(db),
    watchlistLinks: new DrizzleWatchlistLinkRepository(db),
    watchlistTags: new DrizzleWatchlistTagRepository(db),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(db),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(db),
    bucketTargets: new DrizzleBucketTargetRepository(db),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(db),
    instrumentDividendSnapshots:
      new DrizzleInstrumentDividendSnapshotRepository(db),
    stressTestAssumptions: new DrizzleStressTestAssumptionRepository(db),
    stressTestCustomCrises: new DrizzleCustomStressCrisisRepository(db),
    retirementScenarios: new DrizzleRetirementScenarioRepository(db),
    marketFundSheets: new DrizzleMarketFundSheetRepository(db),
    marketFundMonthlyQuotes: new DrizzleMarketFundMonthlyQuoteRepository(db),
  };
}

export function createTransactionalRepositories(
  tx: DbTransaction,
): TransactionalRepositories {
  return {
    accounts: new DrizzleAccountRepository(tx),
    monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
    transactions: new DrizzleCapitalTransactionRepository(tx),
    goals: new DrizzleAnnualGoalRepository(tx),
    settings: new DrizzleAppSettingsRepository(tx),
    catalogOptions: new DrizzleCatalogOptionRepository(tx),
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistLinks: new DrizzleWatchlistLinkRepository(tx),
    watchlistTags: new DrizzleWatchlistTagRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
    bucketTargets: new DrizzleBucketTargetRepository(tx),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(tx),
    instrumentDividendSnapshots:
      new DrizzleInstrumentDividendSnapshotRepository(tx),
    stressTestAssumptions: new DrizzleStressTestAssumptionRepository(tx),
    stressTestCustomCrises: new DrizzleCustomStressCrisisRepository(tx),
    retirementScenarios: new DrizzleRetirementScenarioRepository(tx),
    marketFundSheets: new DrizzleMarketFundSheetRepository(tx),
    marketFundMonthlyQuotes: new DrizzleMarketFundMonthlyQuoteRepository(tx),
  };
}
