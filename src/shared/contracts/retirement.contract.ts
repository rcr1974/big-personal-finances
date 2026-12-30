import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  RetirementBridgeLiquidityStatusSchema,
  RetirementPhaseSchema,
  RetirementReturnSourceSchema,
  RetirementSolvencyStatusSchema,
  RetirementStressStatusSchema,
  RetirementSwrStatusSchema,
} from "./enums.contract";
import {
  MAX_RETIREMENT_STRESS_SEED,
  RETIREMENT_IRPF_MAX_BPS,
  RETIREMENT_IRPF_MIN_BPS,
} from "./retirement.constants";
import { RetirementScenarioParamsSchema } from "./retirement-scenario.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export * from "./retirement.constants";
export * from "./retirement-scenario.contract";

export const RetirementPresetOptionSchema = z.object({
  profile: z.enum(["prudent", "base", "optimistic"]),
  realReturnBps: z.number().int(),
  annualVolatilityBps: z.number().int().min(0),
  returnSource: RetirementReturnSourceSchema,
});
export type RetirementPresetOptionDto = z.infer<
  typeof RetirementPresetOptionSchema
>;

export const GetRetirementDefaultsResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  initialLiquidCapitalCents: NonNegativeCentsSchema,
  initialLiquidCostBasisCents: NonNegativeCentsSchema,
  safetyBucketCents: NonNegativeCentsSchema,
  illiquidAssetsCents: NonNegativeCentsSchema,
  initialIlliquidCostBasisCents: NonNegativeCentsSchema,
  totalCashAccountsCents: NonNegativeCentsSchema,
  pensionPlansInLiquidCents: NonNegativeCentsSchema,
  closedMonthsSampleCount: z.number().int().min(0).max(12),
  averageClosedMonthlyIncomeCents: NonNegativeCentsSchema,
  averageClosedMonthlyExpenseCents: NonNegativeCentsSchema,
  averageClosedMonthlySavingsCents: CentsSchema,
  suggestedMonthlyContributionCents: NonNegativeCentsSchema,
  annualVolatilityBps: z.number().int().min(0),
  returnSource: RetirementReturnSourceSchema,
  presets: z.object({
    prudent: RetirementPresetOptionSchema,
    base: RetirementPresetOptionSchema,
    optimistic: RetirementPresetOptionSchema,
  }),
  suggestedScenario: RetirementScenarioParamsSchema,
});
export type GetRetirementDefaultsResponseDto = z.infer<
  typeof GetRetirementDefaultsResponseSchema
>;

export const EvaluateRetirementInputSchema = z.object({
  scenarioA: RetirementScenarioParamsSchema,
  scenarioB: RetirementScenarioParamsSchema.nullable().optional(),
  includeStressTest: z.boolean().optional(),
  stressSeed: z
    .number()
    .int()
    .min(1)
    .max(MAX_RETIREMENT_STRESS_SEED)
    .optional(),
});
export type EvaluateRetirementInput = z.infer<
  typeof EvaluateRetirementInputSchema
>;

export const RetirementAnnualPointSchema = z.object({
  age: z.number().int(),
  phase: RetirementPhaseSchema,
  startingCapitalCents: NonNegativeCentsSchema,
  annualContributionCents: NonNegativeCentsSchema,
  annualBaseExpenseCents: NonNegativeCentsSchema,
  annualPensionCents: NonNegativeCentsSchema,
  annualEventsNetCents: CentsSchema,
  annualNetWithdrawalCents: NonNegativeCentsSchema,
  annualGrossWithdrawalCents: NonNegativeCentsSchema,
  annualEstimatedTaxCents: NonNegativeCentsSchema,
  annualGrowthCents: CentsSchema,
  endingCapitalCents: NonNegativeCentsSchema,
  endingCostBasisCents: NonNegativeCentsSchema,
  realWithdrawalRateBps: z.number().int().min(0).nullable(),
});
export type RetirementAnnualPointDto = z.infer<
  typeof RetirementAnnualPointSchema
>;

export const RetirementCorrectionLeversSchema = z.object({
  extraMonthlyContributionCents: NonNegativeCentsSchema.nullable(),
  monthlyExpenseReductionCents: NonNegativeCentsSchema.nullable(),
  extraRetirementYears: z.number().int().min(1).nullable(),
});
export type RetirementCorrectionLeversDto = z.infer<
  typeof RetirementCorrectionLeversSchema
>;

export const RetirementDiagnosticSchema = z.object({
  solvency: z.object({
    status: RetirementSolvencyStatusSchema,
    horizonAge: z.number().int(),
    finalCapitalCents: NonNegativeCentsSchema,
    depletionAge: z.number().int().nullable(),
    yearsShortOfHorizon: z.number().int().min(0),
    levers: RetirementCorrectionLeversSchema.nullable(),
  }),
  bridgeLiquidity: z.object({
    status: RetirementBridgeLiquidityStatusSchema,
    bridgeYearsCount: z.number().int().min(0),
    safetyBucketCents: NonNegativeCentsSchema,
    averageBridgeMonthlyDeficitCents: NonNegativeCentsSchema,
    coveredMonthsTenths: z.number().int().min(0).nullable(),
    coversFullBridgePhase: z.boolean(),
  }),
  withdrawalAndStress: z.object({
    peakSwrBridgeBps: z.number().int().min(0).nullable(),
    peakSwrPostPensionBps: z.number().int().min(0).nullable(),
    swrStatus: RetirementSwrStatusSchema,
    survivalProbabilityBps: z.number().int().min(0).max(10_000).nullable(),
    stressStatus: RetirementStressStatusSchema.nullable(),
  }),
});
export type RetirementDiagnosticDto = z.infer<
  typeof RetirementDiagnosticSchema
>;

export const RetirementStressFanPointSchema = z.object({
  age: z.number().int(),
  p10Cents: NonNegativeCentsSchema,
  p25Cents: NonNegativeCentsSchema,
  p50Cents: NonNegativeCentsSchema,
  p75Cents: NonNegativeCentsSchema,
  p90Cents: NonNegativeCentsSchema,
});
export type RetirementStressFanPointDto = z.infer<
  typeof RetirementStressFanPointSchema
>;

export const RetirementStressResultSchema = z.object({
  seed: z.number().int(),
  iterations: z.number().int().min(1),
  annualVolatilityBps: z.number().int().min(0),
  survivalProbabilityBps: z.number().int().min(0).max(10_000),
  p10FinalCapitalCents: NonNegativeCentsSchema,
  p50FinalCapitalCents: NonNegativeCentsSchema,
  p90FinalCapitalCents: NonNegativeCentsSchema,
  p10DepletionAge: z.number().int().nullable(),
  fanSeries: z.array(RetirementStressFanPointSchema),
});
export type RetirementStressResultDto = z.infer<
  typeof RetirementStressResultSchema
>;

export const RetirementScenarioProjectionSchema = z.object({
  initialCapitalCents: NonNegativeCentsSchema,
  initialCostBasisCents: NonNegativeCentsSchema,
  effectiveRealReturnBps: z.number().int(),
  annualVolatilityBps: z.number().int().min(0),
  returnSource: RetirementReturnSourceSchema,
  withdrawalTaxRateBps: z.number().int().min(0),
  capitalAtRetirementCents: NonNegativeCentsSchema,
  finalCapitalCents: NonNegativeCentsSchema,
  totalEstimatedTaxCents: NonNegativeCentsSchema,
  isSustainable: z.boolean(),
  depletionAge: z.number().int().nullable(),
  bridgeYearsCount: z.number().int().min(0),
  peakSwrBridgeBps: z.number().int().min(0).nullable(),
  peakSwrPostPensionBps: z.number().int().min(0).nullable(),
  diagnostic: RetirementDiagnosticSchema,
  annualSeries: z.array(RetirementAnnualPointSchema),
  stressTest: RetirementStressResultSchema.nullable(),
});
export type RetirementScenarioProjectionDto = z.infer<
  typeof RetirementScenarioProjectionSchema
>;

export const RetirementComparisonDeltaSchema = z.object({
  capitalAtRetirementDeltaCents: CentsSchema,
  finalCapitalDeltaCents: CentsSchema,
  totalEstimatedTaxDeltaCents: CentsSchema,
  peakSwrBridgeDeltaBps: z.number().int().nullable(),
  peakSwrPostPensionDeltaBps: z.number().int().nullable(),
});
export type RetirementComparisonDeltaDto = z.infer<
  typeof RetirementComparisonDeltaSchema
>;

export const EvaluateRetirementResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  projectionA: RetirementScenarioProjectionSchema,
  projectionB: RetirementScenarioProjectionSchema.nullable(),
  comparisonDelta: RetirementComparisonDeltaSchema.nullable(),
});
export type EvaluateRetirementResponseDto = z.infer<
  typeof EvaluateRetirementResponseSchema
>;

export const ConvertRetirementPensionInputSchema = z.object({
  grossMonthly14PaymentsCents: CentsSchema.min(
    1,
    "La pensión bruta mensual en 14 pagas debe ser mayor que 0",
  ),
  estimatedIrpfBps: z
    .number()
    .int()
    .min(RETIREMENT_IRPF_MIN_BPS)
    .max(RETIREMENT_IRPF_MAX_BPS),
});
export type ConvertRetirementPensionInput = z.infer<
  typeof ConvertRetirementPensionInputSchema
>;

export const ConvertRetirementPensionResponseSchema = z.object({
  grossAnnualCents: NonNegativeCentsSchema,
  netAnnualCents: NonNegativeCentsSchema,
  netMonthly12PaymentsCents: NonNegativeCentsSchema,
});
export type ConvertRetirementPensionResponseDto = z.infer<
  typeof ConvertRetirementPensionResponseSchema
>;
