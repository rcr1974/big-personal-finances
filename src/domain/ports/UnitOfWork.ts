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

export interface TransactionalRepositories {
  accounts: AccountRepository;
  monthlyFlows: MonthlyFlowRepository;
  vehicles: VehicleRepository;
  valuations: ValuationRepository;
  transactions: CapitalTransactionRepository;
  goals: AnnualGoalRepository;
  settings: AppSettingsRepository;
  catalogOptions: CatalogOptionRepository;
  analysisInstruments: AnalysisInstrumentRepository;
  instrumentAnnualReturns: InstrumentAnnualReturnRepository;
  instrumentMonthlyReturns: InstrumentMonthlyReturnRepository;
  watchlistInstruments: WatchlistInstrumentRepository;
  watchlistLinks: WatchlistLinkRepository;
  watchlistTags: WatchlistTagRepository;
  watchlistAnnualReturns: WatchlistAnnualReturnRepository;
  watchlistMonthlyReturns: WatchlistMonthlyReturnRepository;
  bucketTargets: BucketTargetRepository;
  instrumentXraySnapshots: InstrumentXRaySnapshotRepository;
  instrumentDividendSnapshots: InstrumentDividendSnapshotRepository;
  stressTestAssumptions: StressTestAssumptionRepository;
  stressTestCustomCrises: CustomStressCrisisRepository;
  retirementScenarios: RetirementScenarioRepository;
  marketFundSheets: MarketFundSheetRepository;
  marketFundMonthlyQuotes: MarketFundMonthlyQuoteRepository;
}

export interface UnitOfWork<TRepos = TransactionalRepositories> {
  run<T>(work: (repos: TRepos) => Promise<T>): Promise<T>;
}
