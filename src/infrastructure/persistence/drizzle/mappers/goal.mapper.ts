import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import { parsePersistedStringArrayJson } from "@/infrastructure/persistence/drizzle/mappers/persisted-json";
import type { annualGoals } from "@/infrastructure/persistence/drizzle/schema";

export type AnnualGoalRow = typeof annualGoals.$inferSelect;
export type NewAnnualGoalRow = typeof annualGoals.$inferInsert;

export function mapRowToGoal(row: AnnualGoalRow): AnnualGoal {
  return {
    id: row.id,
    userId: row.userId,
    year: row.year,
    name: row.name,
    type: row.type,
    scope: row.scope,
    scopeIds: parsePersistedStringArrayJson(row.scopeIdsJson, {
      mapper: "annual_goal",
      field: "scopeIdsJson",
      recordId: row.id,
    }),
    targetCents: row.targetCents,
    priorAccumulatedCents: row.priorAccumulatedCents,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapGoalToRow(
  userId: string,
  goal: AnnualGoal,
): NewAnnualGoalRow {
  return {
    id: goal.id,
    userId,
    year: goal.year,
    name: goal.name,
    type: goal.type,
    scope: goal.scope,
    scopeIdsJson: JSON.stringify(goal.scopeIds),
    targetCents: goal.targetCents,
    priorAccumulatedCents: goal.priorAccumulatedCents,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
  };
}
