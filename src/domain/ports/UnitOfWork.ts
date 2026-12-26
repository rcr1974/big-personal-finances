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

export interface TransactionalRepositories {
  accounts: AccountRepository;
  monthlyFlows: MonthlyFlowRepository;
  vehicles: VehicleRepository;
  valuations: ValuationRepository;
  transactions: CapitalTransactionRepository;
  goals: AnnualGoalRepository;
  settings: AppSettingsRepository;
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
}

export interface UnitOfWork<TRepos = TransactionalRepositories> {
  run<T>(work: (repos: TRepos) => Promise<T>): Promise<T>;
}
