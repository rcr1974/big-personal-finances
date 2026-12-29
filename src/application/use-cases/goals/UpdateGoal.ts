import {
  assertGoalScopeIdsExist,
  assertGoalVehicleTypesAllowed,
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

    const nowIso = this.deps.clock.nowIso();
    const updated = updateAnnualGoal(existing, parsed, nowIso);

    await assertGoalVehicleTypesAllowed({
      deps: this.deps,
      userId,
      goal: updated,
      nowIso,
      allowedInactiveKeys:
        existing.scope === "vehicle_types"
          ? new Set(existing.scopeIds)
          : undefined,
    });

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
