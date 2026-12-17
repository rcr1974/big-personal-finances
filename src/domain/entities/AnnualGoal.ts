import type { GoalScope, GoalType } from "@/shared/contracts/enums.contract";

export interface AnnualGoal {
  readonly id: string;
  readonly userId: string;
  readonly year: number;
  readonly name: string;
  readonly type: GoalType;
  readonly scope: GoalScope;
  readonly scopeIdsJson: string;
  readonly targetCents: number;
  readonly priorAccumulatedCents: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}
