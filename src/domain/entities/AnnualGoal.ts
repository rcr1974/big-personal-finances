import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import {
  GoalScopeSchema,
  GoalTypeSchema,
  VehicleTypeSchema,
  type GoalScope,
  type GoalType,
} from "@/shared/contracts/enums.contract";

const MIN_GOAL_YEAR = 2000;
const MAX_GOAL_YEAR = 2100;
const MAX_GOAL_NAME_LENGTH = 100;
const MAX_GOAL_SCOPE_IDS = 100;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface AnnualGoal {
  readonly id: string;
  readonly userId: string;
  readonly year: number;
  readonly name: string;
  readonly type: GoalType;
  readonly scope: GoalScope;
  readonly scopeIds: readonly string[];
  readonly targetCents: number;
  readonly priorAccumulatedCents: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateAnnualGoalParams {
  readonly id: string;
  readonly userId: string;
  readonly year: number;
  readonly name: string;
  readonly type: GoalType;
  readonly scope: GoalScope;
  readonly scopeIds: readonly string[];
  readonly targetCents: number;
  readonly priorAccumulatedCents: number;
  readonly nowIso: string;
}

export interface UpdateAnnualGoalChanges {
  readonly year?: number | undefined;
  readonly name?: string | undefined;
  readonly type?: GoalType | undefined;
  readonly scope?: GoalScope | undefined;
  readonly scopeIds?: readonly string[] | undefined;
  readonly targetCents?: number | undefined;
  readonly priorAccumulatedCents?: number | undefined;
}

interface NormalizedGoalFields {
  readonly year: number;
  readonly name: string;
  readonly type: GoalType;
  readonly scope: GoalScope;
  readonly scopeIds: readonly string[];
  readonly targetCents: number;
  readonly priorAccumulatedCents: number;
}

function validateYear(year: number): number {
  if (
    !Number.isSafeInteger(year) ||
    year < MIN_GOAL_YEAR ||
    year > MAX_GOAL_YEAR
  ) {
    throw new ValidationError(
      `El año debe ser un entero entre ${MIN_GOAL_YEAR} y ${MAX_GOAL_YEAR}.`,
      { field: "year", year },
    );
  }
  return year;
}

function normalizeName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("El nombre es obligatorio.", { field: "name" });
  }
  if (trimmed.length > MAX_GOAL_NAME_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_GOAL_NAME_LENGTH} caracteres.`, {
      field: "name",
      maxLength: MAX_GOAL_NAME_LENGTH,
    });
  }
  return trimmed;
}

export function validateAnnualGoalInvariants(fields: {
  readonly year: number;
  readonly name: string;
  readonly type: GoalType;
  readonly scope: GoalScope;
  readonly scopeIds: readonly string[];
  readonly targetCents: number;
  readonly priorAccumulatedCents: number;
}): NormalizedGoalFields {
  const year = validateYear(fields.year);
  const name = normalizeName(fields.name);

  const parsedType = GoalTypeSchema.safeParse(fields.type);
  if (!parsedType.success) {
    throw new ValidationError("Tipo de objetivo no válido.", {
      field: "type",
      value: fields.type,
    });
  }

  const parsedScope = GoalScopeSchema.safeParse(fields.scope);
  if (!parsedScope.success) {
    throw new ValidationError("Ámbito de objetivo no válido.", {
      field: "scope",
      value: fields.scope,
    });
  }

  const target = Money.fromCents(fields.targetCents);
  if (!target.isPositive()) {
    throw new ValidationError(
      "El importe objetivo debe ser mayor que 0,00 €.",
      { field: "targetCents", targetCents: fields.targetCents },
    );
  }

  const prior = Money.fromCents(fields.priorAccumulatedCents);
  if (prior.isNegative()) {
    throw new ValidationError("El acumulado previo no puede ser negativo.", {
      field: "priorAccumulatedCents",
      priorAccumulatedCents: fields.priorAccumulatedCents,
    });
  }

  const type = parsedType.data;
  const scope = parsedScope.data;
  if (fields.scopeIds.length > MAX_GOAL_SCOPE_IDS) {
    throw new ValidationError(
      `Máximo ${MAX_GOAL_SCOPE_IDS} elementos seleccionados.`,
      { field: "scopeIds", maxItems: MAX_GOAL_SCOPE_IDS },
    );
  }
  const scopeIds = Array.from(new Set(fields.scopeIds));

  if (
    type === "spending_cap" &&
    (scope === "vehicles" || scope === "vehicle_types")
  ) {
    throw new ValidationError(
      "Un techo de gasto solo puede aplicarse a ámbito global o cuentas bancarias.",
      { field: "scope", type, scope },
    );
  }

  if (type === "net_worth_target" && !prior.isZero()) {
    throw new ValidationError(
      "Una meta de patrimonio no admite acumulado previo a la app.",
      { field: "priorAccumulatedCents", priorAccumulatedCents: prior.cents },
    );
  }

  if (scope === "global" && scopeIds.length > 0) {
    throw new ValidationError(
      "El ámbito global no debe incluir elementos seleccionados.",
      { field: "scopeIds" },
    );
  }

  if (scope !== "global" && scopeIds.length === 0) {
    throw new ValidationError(
      "Debe seleccionar al menos un elemento para este ámbito.",
      { field: "scopeIds", scope },
    );
  }

  if (scope === "vehicle_types") {
    const invalidType = scopeIds.find(
      (id) => !VehicleTypeSchema.safeParse(id).success,
    );
    if (invalidType !== undefined) {
      throw new ValidationError("Contiene tipos de vehículo no válidos.", {
        field: "scopeIds",
        invalidType,
      });
    }
  }

  if (scope === "accounts" || scope === "vehicles") {
    const invalidId = scopeIds.find((id) => !UUID_REGEX.test(id));
    if (invalidId !== undefined) {
      throw new ValidationError(
        "Todos los identificadores del ámbito deben ser UUID válidos.",
        { field: "scopeIds", invalidId },
      );
    }
  }

  return {
    year,
    name,
    type,
    scope,
    scopeIds,
    targetCents: target.cents,
    priorAccumulatedCents: prior.cents,
  };
}

export function createAnnualGoal(params: CreateAnnualGoalParams): AnnualGoal {
  const normalized = validateAnnualGoalInvariants({
    year: params.year,
    name: params.name,
    type: params.type,
    scope: params.scope,
    scopeIds: params.scopeIds,
    targetCents: params.targetCents,
    priorAccumulatedCents: params.priorAccumulatedCents,
  });

  return {
    id: params.id,
    userId: params.userId,
    year: normalized.year,
    name: normalized.name,
    type: normalized.type,
    scope: normalized.scope,
    scopeIds: normalized.scopeIds,
    targetCents: normalized.targetCents,
    priorAccumulatedCents: normalized.priorAccumulatedCents,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateAnnualGoal(
  existing: AnnualGoal,
  changes: UpdateAnnualGoalChanges,
  nowIso: string,
): AnnualGoal {
  const hasAnyChange =
    changes.year !== undefined ||
    changes.name !== undefined ||
    changes.type !== undefined ||
    changes.scope !== undefined ||
    changes.scopeIds !== undefined ||
    changes.targetCents !== undefined ||
    changes.priorAccumulatedCents !== undefined;

  if (!hasAnyChange) {
    throw new ValidationError(
      "Debe proporcionar al menos un campo para actualizar.",
    );
  }

  const normalized = validateAnnualGoalInvariants({
    year: changes.year !== undefined ? changes.year : existing.year,
    name: changes.name !== undefined ? changes.name : existing.name,
    type: changes.type !== undefined ? changes.type : existing.type,
    scope: changes.scope !== undefined ? changes.scope : existing.scope,
    scopeIds:
      changes.scopeIds !== undefined ? changes.scopeIds : existing.scopeIds,
    targetCents:
      changes.targetCents !== undefined
        ? changes.targetCents
        : existing.targetCents,
    priorAccumulatedCents:
      changes.priorAccumulatedCents !== undefined
        ? changes.priorAccumulatedCents
        : existing.priorAccumulatedCents,
  });

  return {
    ...existing,
    year: normalized.year,
    name: normalized.name,
    type: normalized.type,
    scope: normalized.scope,
    scopeIds: normalized.scopeIds,
    targetCents: normalized.targetCents,
    priorAccumulatedCents: normalized.priorAccumulatedCents,
    updatedAt: nowIso,
  };
}
