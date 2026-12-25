import {
  loadGoalCalculationContext,
  type GoalContextDependencies,
} from "@/application/use-cases/goals/goal-evaluation-context";
import type { AnnualGoalRepository } from "@/domain/ports/repositories";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import {
  GoalYearSchema,
  type GetAnnualGoalsResponseDto,
} from "@/shared/contracts/goals.contract";

export interface GetAnnualGoalsOptions {
  readonly year?: number | undefined;
}

export interface GetAnnualGoalsDeps extends GoalContextDependencies {
  readonly goalRepository: Pick<AnnualGoalRepository, "findByYear">;
}

export class GetAnnualGoalsUseCase {
  private readonly deps: GetAnnualGoalsDeps;

  constructor(deps: GetAnnualGoalsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    options: GetAnnualGoalsOptions = {},
  ): Promise<GetAnnualGoalsResponseDto> {
    const year =
      options.year !== undefined
        ? GoalYearSchema.parse(options.year)
        : this.deps.clock.currentYearMonth().year;

    const [goals, context] = await Promise.all([
      this.deps.goalRepository.findByYear(userId, year),
      loadGoalCalculationContext(this.deps, userId, year),
    ]);

    return GoalCalculator.evaluateAnnualGoals(goals, year, context);
  }
}
