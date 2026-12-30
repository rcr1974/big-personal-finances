import {
  assertGoalScopeIdsExist,
  assertGoalVehicleTypesAllowed,
  loadGoalCalculationContext,
  type GoalContextDependencies,
} from "@/application/use-cases/goals/goal-evaluation-context";
import { createAnnualGoal } from "@/domain/entities/AnnualGoal";
import type { AnnualGoalRepository } from "@/domain/ports/repositories";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import {
  CreateGoalInputSchema,
  type CreateGoalInput,
  type GoalDto,
} from "@/shared/contracts/goals.contract";

export interface CreateGoalDeps extends GoalContextDependencies {
  readonly goalRepository: Pick<AnnualGoalRepository, "save">;
}

export class CreateGoalUseCase {
  private readonly deps: CreateGoalDeps;

  constructor(deps: CreateGoalDeps) {
    this.deps = deps;
  }

  async execute(userId: string, input: CreateGoalInput): Promise<GoalDto> {
    const parsed = CreateGoalInputSchema.parse(input);
    const nowIso = this.deps.clock.nowIso();

    const goal = createAnnualGoal({
      id: crypto.randomUUID(),
      userId,
      year: parsed.year,
      name: parsed.name,
      type: parsed.type,
      scope: parsed.scope,
      scopeIds: parsed.scopeIds,
      targetCents: parsed.targetCents,
      priorAccumulatedCents: parsed.priorAccumulatedCents,
      nowIso,
    });

    await assertGoalVehicleTypesAllowed({
      deps: this.deps,
      userId,
      goal,
      nowIso,
    });

    const context = await loadGoalCalculationContext(
      this.deps,
      userId,
      goal.year,
    );

    assertGoalScopeIdsExist(goal, context);

    await this.deps.goalRepository.save(userId, goal);

    return GoalCalculator.toGoalDto(goal, context);
  }
}
