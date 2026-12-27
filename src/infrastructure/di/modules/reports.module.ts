import {
  GetExecutiveReportUseCase,
  GetReportsMetadataUseCase,
} from "@/application/use-cases/reports";
import type { Clock } from "@/domain/ports/Clock";
import type { AppRepositories } from "./repositories.module";

export interface ReportsUseCases {
  readonly getMetadata: GetReportsMetadataUseCase;
  readonly getExecutive: GetExecutiveReportUseCase;
}

export interface ReportsModuleDeps {
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "bucketTargets"
    | "goals"
  >;
}

export function createReportsModule(deps: ReportsModuleDeps): ReportsUseCases {
  const { clock, repos } = deps;

  return {
    getMetadata: new GetReportsMetadataUseCase({
      accountRepository: repos.accounts,
      vehicleRepository: repos.vehicles,
      monthlyFlowRepository: repos.monthlyFlows,
      clock,
    }),
    getExecutive: new GetExecutiveReportUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      bucketTargetRepository: repos.bucketTargets,
      goalRepository: repos.goals,
      clock,
    }),
  };
}
