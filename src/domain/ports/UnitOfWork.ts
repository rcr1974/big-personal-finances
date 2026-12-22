import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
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
}

export interface UnitOfWork<TRepos = TransactionalRepositories> {
  run<T>(work: (repos: TRepos) => Promise<T>): Promise<T>;
}
