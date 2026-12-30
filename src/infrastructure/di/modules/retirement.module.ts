import {
  ConvertRetirementPensionUseCase,
  CreateRetirementScenarioUseCase,
  DeleteRetirementScenarioUseCase,
  EvaluateRetirementProjectionUseCase,
  GetRetirementDefaultsUseCase,
  ListRetirementScenariosUseCase,
  UpdateRetirementScenarioUseCase,
  type CreateRetirementScenarioRepos,
  type UpdateRetirementScenarioRepos,
} from "@/application/use-cases/retirement";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleRetirementScenarioRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleRetirementScenarioRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface RetirementUseCases {
  readonly getDefaults: GetRetirementDefaultsUseCase;
  readonly evaluate: EvaluateRetirementProjectionUseCase;
  readonly convertPension: ConvertRetirementPensionUseCase;
  readonly listScenarios: ListRetirementScenariosUseCase;
  readonly createScenario: CreateRetirementScenarioUseCase;
  readonly updateScenario: UpdateRetirementScenarioUseCase;
  readonly deleteScenario: DeleteRetirementScenarioUseCase;
}

export interface RetirementModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "retirementScenarios"
  >;
}

export function createRetirementModule(
  deps: RetirementModuleDeps,
): RetirementUseCases {
  const { db, clock, repos } = deps;

  const patrimonialReadDeps = {
    accountRepository: repos.accounts,
    monthlyFlowRepository: repos.monthlyFlows,
    vehicleRepository: repos.vehicles,
    valuationRepository: repos.valuations,
    transactionRepository: repos.transactions,
    clock,
  };

  const retirementUnitOfWork = new DrizzleUnitOfWork<
    CreateRetirementScenarioRepos & UpdateRetirementScenarioRepos
  >(db, (tx) => ({
    retirementScenarios: new DrizzleRetirementScenarioRepository(tx),
  }));

  return {
    getDefaults: new GetRetirementDefaultsUseCase(patrimonialReadDeps),
    evaluate: new EvaluateRetirementProjectionUseCase(patrimonialReadDeps),
    convertPension: new ConvertRetirementPensionUseCase(),
    listScenarios: new ListRetirementScenariosUseCase({
      retirementScenarioRepository: repos.retirementScenarios,
    }),
    createScenario: new CreateRetirementScenarioUseCase({
      unitOfWork: retirementUnitOfWork,
      clock,
    }),
    updateScenario: new UpdateRetirementScenarioUseCase({
      unitOfWork: retirementUnitOfWork,
      clock,
    }),
    deleteScenario: new DeleteRetirementScenarioUseCase({
      retirementScenarioRepository: repos.retirementScenarios,
    }),
  };
}
