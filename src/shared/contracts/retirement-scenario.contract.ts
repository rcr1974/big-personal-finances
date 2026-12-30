import { z } from "zod";
import { CentsSchema, UuidParamSchema } from "./common.contract";
import {
  RetirementEventFrequencySchema,
  RetirementEventKindSchema,
  RetirementEventTemplateKeySchema,
  RetirementMarketProfileSchema,
} from "./enums.contract";
import {
  MAX_RETIREMENT_EVENTS_PER_SCENARIO,
  RETIREMENT_CURRENT_AGE_MAX,
  RETIREMENT_CURRENT_AGE_MIN,
  RETIREMENT_CUSTOM_RETURN_MAX_BPS,
  RETIREMENT_CUSTOM_RETURN_MIN_BPS,
  RETIREMENT_EVENT_NAME_MAX_LENGTH,
  RETIREMENT_EVENT_NAME_MIN_LENGTH,
  RETIREMENT_HORIZON_AGE_DEFAULT,
  RETIREMENT_HORIZON_AGE_MAX,
  RETIREMENT_INFLATION_DEFAULT_BPS,
  RETIREMENT_INFLATION_MAX_BPS,
  RETIREMENT_INFLATION_MIN_BPS,
  RETIREMENT_PENSION_START_AGE_DEFAULT,
  RETIREMENT_PENSION_START_AGE_MAX,
  RETIREMENT_PENSION_START_AGE_MIN,
  RETIREMENT_SCENARIO_NAME_MAX_LENGTH,
  RETIREMENT_SCENARIO_NAME_MIN_LENGTH,
  RETIREMENT_TARGET_AGE_MAX,
  RETIREMENT_TAX_RATE_DEFAULT_BPS,
  RETIREMENT_TAX_RATE_MAX_BPS,
  RETIREMENT_TAX_RATE_MIN_BPS,
} from "./retirement.constants";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const CashFlowEventSchema = z
  .object({
    id: UuidParamSchema,
    name: z
      .string()
      .trim()
      .min(RETIREMENT_EVENT_NAME_MIN_LENGTH, "El nombre del evento es obligatorio")
      .max(
        RETIREMENT_EVENT_NAME_MAX_LENGTH,
        `Máximo ${RETIREMENT_EVENT_NAME_MAX_LENGTH} caracteres`,
      ),
    kind: RetirementEventKindSchema,
    frequency: RetirementEventFrequencySchema,
    templateKey: RetirementEventTemplateKeySchema,
    amountCents: CentsSchema.min(1, "El importe del evento debe ser mayor que 0"),
    startAge: z
      .number()
      .int()
      .min(RETIREMENT_CURRENT_AGE_MIN)
      .max(RETIREMENT_HORIZON_AGE_MAX),
    endAge: z
      .number()
      .int()
      .min(RETIREMENT_CURRENT_AGE_MIN)
      .max(RETIREMENT_HORIZON_AGE_MAX)
      .nullable(),
    isInflationIndexed: z.boolean(),
  })
  .superRefine((event, ctx) => {
    if (event.frequency === "one_time" && event.endAge !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endAge"],
        message: "Un evento puntual no puede definir edad de fin.",
      });
    }
    if (event.frequency === "monthly") {
      if (event.endAge === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endAge"],
          message: "Un evento mensual requiere edad de fin.",
        });
      } else if (event.endAge < event.startAge) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endAge"],
          message: "La edad de fin debe ser igual o posterior a la edad de inicio.",
        });
      }
    }
  });

export type CashFlowEventDto = z.infer<typeof CashFlowEventSchema>;

export const RetirementScenarioFieldsShape = {
  name: z
    .string()
    .trim()
    .min(
      RETIREMENT_SCENARIO_NAME_MIN_LENGTH,
      "El nombre del escenario es obligatorio",
    )
    .max(
      RETIREMENT_SCENARIO_NAME_MAX_LENGTH,
      `Máximo ${RETIREMENT_SCENARIO_NAME_MAX_LENGTH} caracteres`,
    ),
  isDefault: z.boolean(),
  currentAge: z
    .number()
    .int()
    .min(RETIREMENT_CURRENT_AGE_MIN)
    .max(RETIREMENT_CURRENT_AGE_MAX),
  targetRetirementAge: z
    .number()
    .int()
    .min(RETIREMENT_CURRENT_AGE_MIN)
    .max(RETIREMENT_TARGET_AGE_MAX),
  horizonAge: z
    .number()
    .int()
    .min(RETIREMENT_CURRENT_AGE_MIN + 1)
    .max(RETIREMENT_HORIZON_AGE_MAX),
  initialLiquidCapitalCents: NonNegativeCentsSchema.nullable(),
  includeIlliquidAssets: z.boolean(),
  monthlyContributionCents: NonNegativeCentsSchema,
  monthlyRetirementExpenseCents: CentsSchema.min(
    1,
    "El gasto mensual en retiro debe ser mayor que 0",
  ),
  publicPensionMonthlyNetCents: NonNegativeCentsSchema,
  publicPensionStartAge: z
    .number()
    .int()
    .min(RETIREMENT_PENSION_START_AGE_MIN)
    .max(RETIREMENT_PENSION_START_AGE_MAX),
  marketProfile: RetirementMarketProfileSchema,
  customRealReturnBps: z
    .number()
    .int()
    .min(RETIREMENT_CUSTOM_RETURN_MIN_BPS)
    .max(RETIREMENT_CUSTOM_RETURN_MAX_BPS)
    .nullable(),
  withdrawalTaxRateBps: z
    .number()
    .int()
    .min(RETIREMENT_TAX_RATE_MIN_BPS)
    .max(RETIREMENT_TAX_RATE_MAX_BPS),
  referenceInflationBps: z
    .number()
    .int()
    .min(RETIREMENT_INFLATION_MIN_BPS)
    .max(RETIREMENT_INFLATION_MAX_BPS),
  events: z
    .array(CashFlowEventSchema)
    .max(
      MAX_RETIREMENT_EVENTS_PER_SCENARIO,
      `Máximo ${MAX_RETIREMENT_EVENTS_PER_SCENARIO} eventos por escenario`,
    ),
};

function refineScenarioCrossFields(
  data: {
    readonly currentAge: number;
    readonly targetRetirementAge: number;
    readonly horizonAge: number;
    readonly marketProfile: z.infer<typeof RetirementMarketProfileSchema>;
    readonly customRealReturnBps: number | null;
    readonly events: readonly CashFlowEventDto[];
  },
  ctx: z.RefinementCtx,
): void {
  if (data.targetRetirementAge < data.currentAge) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetRetirementAge"],
      message: "La edad de retiro debe ser igual o superior a la edad actual.",
    });
  }
  if (data.horizonAge <= data.targetRetirementAge) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["horizonAge"],
      message: "La edad horizonte debe ser estrictamente mayor que la de retiro.",
    });
  }
  if (data.marketProfile === "custom" && data.customRealReturnBps === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["customRealReturnBps"],
      message:
        "La rentabilidad real manual es obligatoria cuando el perfil es custom.",
    });
  }
  if (data.marketProfile !== "custom" && data.customRealReturnBps !== null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["customRealReturnBps"],
      message:
        "La rentabilidad real manual solo puede informarse con el perfil custom.",
    });
  }
  const seenEventIds = new Set<string>();
  data.events.forEach((event, index) => {
    if (seenEventIds.has(event.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["events", index, "id"],
        message: "Identificador de evento duplicado en el escenario.",
      });
    } else {
      seenEventIds.add(event.id);
    }
    if (event.startAge > data.horizonAge) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["events", index, "startAge"],
        message:
          "La edad de inicio del evento no puede superar la edad horizonte.",
      });
    }
  });
}

export const RetirementScenarioParamsSchema = z
  .object({
    ...RetirementScenarioFieldsShape,
    isDefault: RetirementScenarioFieldsShape.isDefault.default(false),
    horizonAge: RetirementScenarioFieldsShape.horizonAge.default(
      RETIREMENT_HORIZON_AGE_DEFAULT,
    ),
    includeIlliquidAssets:
      RetirementScenarioFieldsShape.includeIlliquidAssets.default(false),
    monthlyContributionCents:
      RetirementScenarioFieldsShape.monthlyContributionCents.default(0),
    publicPensionMonthlyNetCents:
      RetirementScenarioFieldsShape.publicPensionMonthlyNetCents.default(0),
    publicPensionStartAge:
      RetirementScenarioFieldsShape.publicPensionStartAge.default(
        RETIREMENT_PENSION_START_AGE_DEFAULT,
      ),
    marketProfile: RetirementScenarioFieldsShape.marketProfile.default("base"),
    withdrawalTaxRateBps:
      RetirementScenarioFieldsShape.withdrawalTaxRateBps.default(
        RETIREMENT_TAX_RATE_DEFAULT_BPS,
      ),
    referenceInflationBps:
      RetirementScenarioFieldsShape.referenceInflationBps.default(
        RETIREMENT_INFLATION_DEFAULT_BPS,
      ),
    events: RetirementScenarioFieldsShape.events.default([]),
  })
  .superRefine(refineScenarioCrossFields);

export type RetirementScenarioParamsDto = z.infer<
  typeof RetirementScenarioParamsSchema
>;

export const RetirementScenarioDtoSchema = z
  .object({
    id: UuidParamSchema,
    ...RetirementScenarioFieldsShape,
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .superRefine(refineScenarioCrossFields);

export type RetirementScenarioDto = z.infer<typeof RetirementScenarioDtoSchema>;

export const CreateRetirementScenarioInputSchema =
  RetirementScenarioParamsSchema;
export type CreateRetirementScenarioInput = z.infer<
  typeof CreateRetirementScenarioInputSchema
>;

export const UpdateRetirementScenarioInputSchema = z
  .object(RetirementScenarioFieldsShape)
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe proporcionar al menos un campo para actualizar.",
  });
export type UpdateRetirementScenarioInput = z.infer<
  typeof UpdateRetirementScenarioInputSchema
>;

export const ListRetirementScenariosResponseSchema = z.object({
  scenarios: z.array(RetirementScenarioDtoSchema),
});
export type ListRetirementScenariosResponseDto = z.infer<
  typeof ListRetirementScenariosResponseSchema
>;
