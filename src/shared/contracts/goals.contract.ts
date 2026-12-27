import { z } from "zod";
import { CentsSchema } from "./common.contract";
import {
  GoalScopeSchema,
  GoalStatusSchema,
  GoalTypeSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

const UuidSchema = z.string().uuid();
const MAX_GOAL_SCOPE_IDS = 100;
const MAX_GOAL_SCOPE_ID_LENGTH = 64;
const GoalScopeIdsSchema = z
  .array(z.string().max(MAX_GOAL_SCOPE_ID_LENGTH, "Identificador demasiado largo"))
  .max(MAX_GOAL_SCOPE_IDS, `Máximo ${MAX_GOAL_SCOPE_IDS} elementos seleccionados`);

export const GoalYearSchema = z.coerce
  .number<number>()
  .int("El año debe ser un número entero")
  .min(2000, "Año mínimo 2000")
  .max(2100, "Año máximo 2100");

export const GoalTargetCentsSchema = CentsSchema.min(
  1,
  "El importe objetivo debe ser mayor que 0,00 €",
);

export const GoalDtoSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int(),
  name: z.string().min(1),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: z.array(z.string()),
  scopeLabels: z.array(z.string()),
  targetCents: GoalTargetCentsSchema,
  priorAccumulatedCents: NonNegativeCentsSchema,
  currentCents: CentsSchema,
  remainingCents: NonNegativeCentsSchema,
  progressRatio: z.number(),
  expectedPaceRatio: z.number(),
  projectedYearEndCents: CentsSchema.nullable(),
  status: GoalStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type GoalDto = z.infer<typeof GoalDtoSchema>;

export const GetAnnualGoalsQuerySchema = z.object({
  year: GoalYearSchema.optional(),
});

export type GetAnnualGoalsQuery = z.infer<typeof GetAnnualGoalsQuerySchema>;

export const GetAnnualGoalsResponseSchema = z.object({
  year: z.number().int(),
  monthsElapsed: z.number().int().min(0).max(12),
  expectedPaceRatio: z.number().min(0).max(1),
  goals: z.array(GoalDtoSchema),
  summary: z.object({
    totalCount: z.number().int().min(0),
    onTrackOrCompletedCount: z.number().int().min(0),
    attentionNeededCount: z.number().int().min(0),
  }),
});

export type GetAnnualGoalsResponseDto = z.infer<
  typeof GetAnnualGoalsResponseSchema
>;

const GoalFieldsSchema = z.object({
  year: GoalYearSchema,
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(100, "Máximo 100 caracteres"),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: GoalScopeIdsSchema.default([]),
  targetCents: GoalTargetCentsSchema,
  priorAccumulatedCents: NonNegativeCentsSchema.default(0),
});

function validateGoalCompatibility(
  data: {
    type: z.infer<typeof GoalTypeSchema>;
    scope: z.infer<typeof GoalScopeSchema>;
    scopeIds: string[];
    priorAccumulatedCents: number;
  },
  ctx: z.RefinementCtx,
): void {
  if (
    data.type === "spending_cap" &&
    (data.scope === "vehicles" || data.scope === "vehicle_types")
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["scope"],
      message:
        "Un techo de gasto solo puede aplicarse a ámbito global o cuentas bancarias",
    });
  }
  if (data.type === "net_worth_target" && data.priorAccumulatedCents !== 0) {
    ctx.addIssue({
      code: "custom",
      path: ["priorAccumulatedCents"],
      message: "Una meta de patrimonio no admite acumulado previo a la app",
    });
  }
  if (data.scope === "global" && data.scopeIds.length > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["scopeIds"],
      message: "El ámbito global no debe incluir elementos seleccionados",
    });
  }
  if (data.scope !== "global" && data.scopeIds.length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["scopeIds"],
      message: "Debe seleccionar al menos un elemento para este ámbito",
    });
  }
  if (data.scope === "vehicle_types") {
    const invalid = data.scopeIds.some(
      (id) => !VehicleTypeSchema.safeParse(id).success,
    );
    if (invalid) {
      ctx.addIssue({
        code: "custom",
        path: ["scopeIds"],
        message: "Contiene tipos de vehículo no válidos",
      });
    }
  }
  if (data.scope === "accounts" || data.scope === "vehicles") {
    const invalid = data.scopeIds.some(
      (id) => !UuidSchema.safeParse(id).success,
    );
    if (invalid) {
      ctx.addIssue({
        code: "custom",
        path: ["scopeIds"],
        message: "Todos los identificadores del ámbito deben ser UUID válidos",
      });
    }
  }
}

export const CreateGoalInputSchema = GoalFieldsSchema.superRefine(
  validateGoalCompatibility,
);

export type CreateGoalInput = z.input<typeof CreateGoalInputSchema>;

export const UpdateGoalInputSchema = z
  .object({
    year: GoalYearSchema.optional(),
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(100, "Máximo 100 caracteres")
      .optional(),
    type: GoalTypeSchema.optional(),
    scope: GoalScopeSchema.optional(),
    scopeIds: GoalScopeIdsSchema.optional(),
    targetCents: GoalTargetCentsSchema.optional(),
    priorAccumulatedCents: NonNegativeCentsSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateGoalInput = z.input<typeof UpdateGoalInputSchema>;
