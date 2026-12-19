import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import { ValidationError } from "@/domain/errors/DomainError";
import type { annualGoals } from "@/infrastructure/persistence/drizzle/schema";

export type AnnualGoalRow = typeof annualGoals.$inferSelect;
export type NewAnnualGoalRow = typeof annualGoals.$inferInsert;

function parseScopeIdsJson(raw: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ValidationError("El campo scope_ids_json almacenado es inválido.");
  }

  if (
    !Array.isArray(parsed) ||
    !parsed.every((item): item is string => typeof item === "string")
  ) {
    throw new ValidationError(
      "El campo scope_ids_json debe ser un array JSON de cadenas.",
    );
  }

  return parsed;
}

export function mapRowToGoal(row: AnnualGoalRow): AnnualGoal {
  return {
    id: row.id,
    userId: row.userId,
    year: row.year,
    name: row.name,
    type: row.type,
    scope: row.scope,
    scopeIds: parseScopeIdsJson(row.scopeIdsJson),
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
