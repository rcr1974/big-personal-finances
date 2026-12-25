import {
  assertGoalScopeIdsExist,
  loadGoalCalculationContext,
  type GoalContextDependencies,
} from "@/application/use-cases/goals/goal-evaluation-context";
import { updateAnnualGoal } from "@/domain/entities/AnnualGoal";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { AnnualGoalRepository } from "@/domain/ports/repositories";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import {
  UpdateGoalInputSchema,
  type GoalDto,
  type UpdateGoalInput,
} from "@/shared/contracts/goals.contract";

export interface UpdateGoalDeps extends GoalContextDependencies {
  readonly goalRepository: Pick<AnnualGoalRepository, "findById" | "update">;
}

export class UpdateGoalUseCase {
  private readonly deps: UpdateGoalDeps;

  constructor(deps: UpdateGoalDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalDto> {
    const parsed = UpdateGoalInputSchema.parse(input);
    const existing = await this.deps.goalRepository.findById(userId, goalId);
    if (existing === null) {
      throw new NotFoundError("Objetivo anual no encontrado.", { goalId });
    }

    const updated = updateAnnualGoal(
      existing,
      parsed,
      this.deps.clock.nowIso(),
    );

    const context = await loadGoalCalculationContext(
      this.deps,
      userId,
      updated.year,
    );

    assertGoalScopeIdsExist(updated, context);

    await this.deps.goalRepository.update(userId, updated);

    return GoalCalculator.toGoalDto(updated, context);
  }
}
