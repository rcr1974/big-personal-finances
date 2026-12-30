import {
  GenerateLedgerWorkbookUseCase,
  GetExecutiveReportUseCase,
  GetReportsMetadataUseCase,
} from "@/application/use-cases/reports";
import type { Clock } from "@/domain/ports/Clock";
import type { SpreadsheetGenerator } from "@/domain/ports/SpreadsheetGenerator";
import { WriteExcelSpreadsheetGenerator } from "@/infrastructure/reports/WriteExcelSpreadsheetGenerator";
import type { AppRepositories } from "./repositories.module";

export interface ReportsUseCases {
  readonly getMetadata: GetReportsMetadataUseCase;
  readonly getExecutive: GetExecutiveReportUseCase;
  readonly generateLedger: GenerateLedgerWorkbookUseCase;
}

export interface ReportsModuleDeps {
  readonly clock: Clock;
  readonly spreadsheetGenerator?: SpreadsheetGenerator | undefined;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "bucketTargets"
    | "goals"
    | "catalogOptions"
  >;
}

export function createReportsModule(deps: ReportsModuleDeps): ReportsUseCases {
  const { clock, repos } = deps;
  const spreadsheetGenerator =
    deps.spreadsheetGenerator ?? new WriteExcelSpreadsheetGenerator();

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
      catalogOptionRepository: repos.catalogOptions,
      clock,
    }),
    generateLedger: new GenerateLedgerWorkbookUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      bucketTargetRepository: repos.bucketTargets,
      goalRepository: repos.goals,
      catalogOptionRepository: repos.catalogOptions,
      spreadsheetGenerator,
      clock,
    }),
  };
}
