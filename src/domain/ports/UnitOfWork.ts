import type {
  AccountRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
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
}

export interface UnitOfWork {
  run<T>(work: (repos: TransactionalRepositories) => Promise<T>): Promise<T>;
}
