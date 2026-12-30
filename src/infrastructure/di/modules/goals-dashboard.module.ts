import { GetDashboardSnapshotUseCase } from "@/application/use-cases/dashboard";
import {
  CreateGoalUseCase,
  DeleteGoalUseCase,
  GetAnnualGoalsUseCase,
  UpdateGoalUseCase,
} from "@/application/use-cases/goals";
import type { Clock } from "@/domain/ports/Clock";
import type { AppRepositories } from "./repositories.module";

export interface GoalsUseCases {
  readonly getAnnual: GetAnnualGoalsUseCase;
  readonly create: CreateGoalUseCase;
  readonly update: UpdateGoalUseCase;
  readonly remove: DeleteGoalUseCase;
}

export interface DashboardUseCases {
  readonly getSnapshot: GetDashboardSnapshotUseCase;
}

export interface GoalsDashboardModuleDeps {
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "goals"
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "catalogOptions"
  >;
}

export function createGoalsDashboardModule(deps: GoalsDashboardModuleDeps): {
  readonly goals: GoalsUseCases;
  readonly dashboard: DashboardUseCases;
} {
  const { clock, repos } = deps;

  const goalContextDeps = {
    accountRepository: repos.accounts,
    monthlyFlowRepository: repos.monthlyFlows,
    vehicleRepository: repos.vehicles,
    valuationRepository: repos.valuations,
    transactionRepository: repos.transactions,
    catalogOptionRepository: repos.catalogOptions,
    clock,
  };

  return {
    goals: {
      getAnnual: new GetAnnualGoalsUseCase({
        ...goalContextDeps,
        goalRepository: repos.goals,
      }),
      create: new CreateGoalUseCase({
        ...goalContextDeps,
        goalRepository: repos.goals,
      }),
      update: new UpdateGoalUseCase({
        ...goalContextDeps,
        goalRepository: repos.goals,
      }),
      remove: new DeleteGoalUseCase(repos.goals),
    },
    dashboard: {
      getSnapshot: new GetDashboardSnapshotUseCase({
        ...goalContextDeps,
        goalRepository: repos.goals,
      }),
    },
  };
}
