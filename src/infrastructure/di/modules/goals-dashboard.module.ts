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
  >;
}

export function createGoalsDashboardModule(deps: GoalsDashboardModuleDeps): {
  readonly goals: GoalsUseCases;
  readonly dashboard: DashboardUseCases;
} {
  const { clock, repos } = deps;

  return {
    goals: {
      getAnnual: new GetAnnualGoalsUseCase(
        repos.goals,
        repos.accounts,
        repos.monthlyFlows,
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        clock,
      ),
      create: new CreateGoalUseCase(
        repos.goals,
        repos.accounts,
        repos.monthlyFlows,
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        clock,
      ),
      update: new UpdateGoalUseCase(
        repos.goals,
        repos.accounts,
        repos.monthlyFlows,
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        clock,
      ),
      remove: new DeleteGoalUseCase(repos.goals),
    },
    dashboard: {
      getSnapshot: new GetDashboardSnapshotUseCase(
        repos.accounts,
        repos.monthlyFlows,
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        repos.goals,
        clock,
      ),
    },
  };
}
