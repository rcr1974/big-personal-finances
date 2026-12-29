import { z } from "zod";
import { KidRiskLevelSchema } from "./buckets.contract";
import { CentsSchema, UuidParamSchema, YearMonthSchema } from "./common.contract";
import {
  PatrimonialBucketSchema,
  StressTestDegradationReasonSchema,
  StressTestEstimationModeSchema,
  StressTestProxyKeySchema,
  StressTestResolvedSourceSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const STRESS_SHOCK_MIN_BPS = -9000;
export const STRESS_SHOCK_MAX_BPS = -100;
export const STRESS_MANUAL_SENSITIVITY_MIN_BPS = -20000;
export const STRESS_MANUAL_SENSITIVITY_MAX_BPS = 30000;
export const STRESS_CRISIS_DRAWDOWN_MIN_BPS = -9900;
export const STRESS_CRISIS_DRAWDOWN_MAX_BPS = 5000;
export const STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS = -1;
export const STRESS_CASH_DRAWDOWN_MIN_BPS = -2000;
export const STRESS_CASH_DRAWDOWN_MAX_BPS = 2000;
export const STRESS_GOLD_DRAWDOWN_MAX_BPS = 15000;
export const STRESS_RECOVERY_MONTHS_MIN = 1;
export const STRESS_RECOVERY_MONTHS_MAX = 240;
export const STRESS_CRISIS_NAME_MIN_LENGTH = 3;
export const STRESS_CRISIS_NAME_MAX_LENGTH = 80;
export const STRESS_NOTES_MAX_LENGTH = 400;

export const StressTestBenchmarkSeriesSourceSchema = z.enum([
  "user_monthly_series",
  "system_reference_series",
]);
export type StressTestBenchmarkSeriesSource = z.infer<
  typeof StressTestBenchmarkSeriesSourceSchema
>;

export const ManualSensitivityBpsSchema = z
  .number()
  .int("La sensibilidad manual debe ser un entero en puntos básicos.")
  .min(STRESS_MANUAL_SENSITIVITY_MIN_BPS)
  .max(STRESS_MANUAL_SENSITIVITY_MAX_BPS);

export const ManualCrisisShockBpsSchema = z
  .number()
  .int("La caída manual en crisis debe ser un entero en puntos básicos.")
  .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
  .max(STRESS_CRISIS_DRAWDOWN_MAX_BPS);

export const StressTestAssumptionDtoSchema = z.object({
  id: UuidParamSchema,
  vehicleId: UuidParamSchema,
  mode: StressTestEstimationModeSchema,
  proxyKey: StressTestProxyKeySchema.nullable(),
  manualSensitivityBps: ManualSensitivityBpsSchema.nullable(),
  manualCrisisShockBps: ManualCrisisShockBpsSchema.nullable(),
  notes: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
  updatedAt: z.string().datetime(),
});
export type StressTestAssumptionDto = z.infer<
  typeof StressTestAssumptionDtoSchema
>;

export const UpsertStressTestAssumptionInputSchema = z
  .object({
    mode: StressTestEstimationModeSchema,
    proxyKey: StressTestProxyKeySchema.nullable().optional(),
    manualSensitivityBps: ManualSensitivityBpsSchema.nullable().optional(),
    manualCrisisShockBps: ManualCrisisShockBpsSchema.nullable().optional(),
    notes: z.string().trim().max(STRESS_NOTES_MAX_LENGTH).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "proxy" && (data.proxyKey === undefined || data.proxyKey === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proxyKey"],
        message: "El proxy de categoría es obligatorio cuando el modo es proxy.",
      });
    }
    if (data.mode === "manual") {
      if (data.manualSensitivityBps === undefined || data.manualSensitivityBps === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["manualSensitivityBps"],
          message: "La sensibilidad manual es obligatoria cuando el modo es manual.",
        });
      }
      if (data.manualCrisisShockBps === undefined || data.manualCrisisShockBps === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["manualCrisisShockBps"],
          message: "La caída manual en crisis es obligatoria cuando el modo es manual.",
        });
      }
    }
  });
export type UpsertStressTestAssumptionInput = z.infer<
  typeof UpsertStressTestAssumptionInputSchema
>;

export const CustomStressCrisisFieldsShape = {
  name: z
    .string()
    .trim()
    .min(
      STRESS_CRISIS_NAME_MIN_LENGTH,
      `El nombre debe tener al menos ${STRESS_CRISIS_NAME_MIN_LENGTH} caracteres.`,
    )
    .max(
      STRESS_CRISIS_NAME_MAX_LENGTH,
      `El nombre no puede superar ${STRESS_CRISIS_NAME_MAX_LENGTH} caracteres.`,
    ),
  peakMonth: YearMonthSchema,
  troughMonth: YearMonthSchema,
  recoveryMonths: z
    .number()
    .int("Los meses de recuperación deben ser un número entero.")
    .min(STRESS_RECOVERY_MONTHS_MIN)
    .max(STRESS_RECOVERY_MONTHS_MAX),
  msciWorldDrawdownBps: z
    .number()
    .int("La caída de MSCI World (EUR) debe ser un entero en puntos básicos.")
    .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
    .max(
      STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS,
      "La caída de MSCI World (EUR) debe ser estrictamente negativa.",
    ),
  balanced6040DrawdownBps: z
    .number()
    .int()
    .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
    .max(STRESS_CRISIS_DRAWDOWN_MAX_BPS),
  bondEurDrawdownBps: z
    .number()
    .int()
    .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
    .max(STRESS_CRISIS_DRAWDOWN_MAX_BPS),
  cashEurDrawdownBps: z
    .number()
    .int()
    .min(STRESS_CASH_DRAWDOWN_MIN_BPS)
    .max(STRESS_CASH_DRAWDOWN_MAX_BPS),
  goldEurDrawdownBps: z
    .number()
    .int()
    .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
    .max(STRESS_GOLD_DRAWDOWN_MAX_BPS),
  alternativesDrawdownBps: z
    .number()
    .int()
    .min(STRESS_CRISIS_DRAWDOWN_MIN_BPS)
    .max(STRESS_CRISIS_DRAWDOWN_MAX_BPS),
  description: z
    .string()
    .trim()
    .max(STRESS_NOTES_MAX_LENGTH)
    .nullable()
    .optional(),
};

export const CreateCustomStressCrisisInputSchema = z
  .object(CustomStressCrisisFieldsShape)
  .refine((data) => data.troughMonth >= data.peakMonth, {
    path: ["troughMonth"],
    message: "El mes valle debe ser igual o posterior al mes pico.",
  });
export type CreateCustomStressCrisisInput = z.infer<
  typeof CreateCustomStressCrisisInputSchema
>;

export const UpdateCustomStressCrisisInputSchema =
  CreateCustomStressCrisisInputSchema;
export type UpdateCustomStressCrisisInput = z.infer<
  typeof UpdateCustomStressCrisisInputSchema
>;

export const CustomStressCrisisDtoSchema = z.object({
  id: UuidParamSchema,
  ...CustomStressCrisisFieldsShape,
  description: z.string().max(STRESS_NOTES_MAX_LENGTH).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CustomStressCrisisDto = z.infer<typeof CustomStressCrisisDtoSchema>;

export const EvaluateStressTestInputSchema = z.object({
  shockBps: z
    .number()
    .int("El escenario de caída debe ser un entero en puntos básicos.")
    .min(STRESS_SHOCK_MIN_BPS)
    .max(STRESS_SHOCK_MAX_BPS)
    .optional(),
  crisisId: z.string().trim().min(1).max(80).optional(),
  customMonthlyExpenseCents: CentsSchema.min(1).nullable().optional(),
});
export type EvaluateStressTestInput = z.infer<
  typeof EvaluateStressTestInputSchema
>;

export const StressTestProxyDrawdownsMapSchema = z.record(
  StressTestProxyKeySchema,
  z.number().int(),
);

export const StressTestProxyDefinitionDtoSchema = z.object({
  proxyKey: StressTestProxyKeySchema,
  label: z.string().min(1),
  defaultDownsideCaptureBps: z.number().int(),
  episodeDrawdownsBps: z.record(z.string(), z.number().int()),
});
export type StressTestProxyDefinitionDto = z.infer<
  typeof StressTestProxyDefinitionDtoSchema
>;

export const StressTestEpisodeDtoSchema = z.object({
  id: z.string().min(1),
  isSystem: z.boolean(),
  name: z.string().min(1),
  peakMonth: YearMonthSchema,
  troughMonth: YearMonthSchema,
  recoveryMonths: z.number().int().min(1),
  msciWorldDrawdownBps: z.number().int(),
  balanced6040DrawdownBps: z.number().int(),
  proxyDrawdownsBps: StressTestProxyDrawdownsMapSchema,
  description: z.string().nullable(),
});
export type StressTestEpisodeDto = z.infer<typeof StressTestEpisodeDtoSchema>;

export const StressTestVehicleDiagnosticsDtoSchema = z.object({
  linkedAnalysisInstrumentId: UuidParamSchema.nullable(),
  commonMonthsCount: z.number().int().min(0),
  downMonthsCount: z.number().int().min(0),
  rSquaredBps: z.number().int().nullable(),
  downsideCaptureBps: z.number().int().nullable(),
  beta: z.number().nullable(),
});
export type StressTestVehicleDiagnosticsDto = z.infer<
  typeof StressTestVehicleDiagnosticsDtoSchema
>;

export const StressTestVehicleImpactDtoSchema = z.object({
  vehicleId: UuidParamSchema,
  vehicleName: z.string().min(1),
  vehicleType: VehicleTypeSchema,
  institution: z.string().min(1),
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  currentValueCents: NonNegativeCentsSchema,
  portfolioWeightBps: z.number().int().min(0),
  assumptionMode: StressTestEstimationModeSchema,
  effectiveProxyKey: StressTestProxyKeySchema,
  resolvedSource: StressTestResolvedSourceSchema,
  degradationReason: StressTestDegradationReasonSchema.nullable(),
  effectiveSensitivityBps: z.number().int().nullable(),
  estimatedShockBps: z.number().int(),
  estimatedImpactCents: CentsSchema,
  postStressValueCents: NonNegativeCentsSchema,
  lossContributionBps: z.number().int().min(0),
  isHighRiskContributor: z.boolean(),
  diagnostics: StressTestVehicleDiagnosticsDtoSchema,
  assumption: StressTestAssumptionDtoSchema.nullable(),
});
export type StressTestVehicleImpactDto = z.infer<
  typeof StressTestVehicleImpactDtoSchema
>;

export const StressTestBucketImpactDtoSchema = z.object({
  bucketKey: PatrimonialBucketSchema.nullable(),
  currentValueCents: NonNegativeCentsSchema,
  portfolioWeightBps: z.number().int().min(0),
  estimatedShockBps: z.number().int(),
  estimatedImpactCents: CentsSchema,
  postStressValueCents: NonNegativeCentsSchema,
  lossContributionBps: z.number().int().min(0),
  vehiclesCount: z.number().int().min(0),
  accountsCount: z.number().int().min(0),
});
export type StressTestBucketImpactDto = z.infer<
  typeof StressTestBucketImpactDtoSchema
>;

export const StressTestRunwayDtoSchema = z.object({
  safetyBucketCents: NonNegativeCentsSchema,
  totalCashAccountsCents: NonNegativeCentsSchema,
  averageClosedMonthlyExpenseCents: NonNegativeCentsSchema,
  closedMonthsSampleCount: z.number().int().min(0),
  effectiveMonthlyExpenseCents: NonNegativeCentsSchema,
  isCustomMonthlyExpense: z.boolean(),
  runwayMonthsTenths: z.number().int().min(0).nullable(),
  recoveryCoverageBps: z.number().int().min(0).nullable(),
});
export type StressTestRunwayDto = z.infer<typeof StressTestRunwayDtoSchema>;

export const StressTestSourceBreakdownDtoSchema = z.object({
  realDataCount: z.number().int().min(0),
  categoryProxyCount: z.number().int().min(0),
  manualOverrideCount: z.number().int().min(0),
  realDataValueCents: NonNegativeCentsSchema,
  categoryProxyValueCents: NonNegativeCentsSchema,
  manualOverrideValueCents: NonNegativeCentsSchema,
});
export type StressTestSourceBreakdownDto = z.infer<
  typeof StressTestSourceBreakdownDtoSchema
>;

export const StressTestEpisodeSummaryRowDtoSchema = z.object({
  episodeId: z.string().min(1),
  name: z.string().min(1),
  isSystem: z.boolean(),
  peakMonth: YearMonthSchema,
  troughMonth: YearMonthSchema,
  recoveryMonths: z.number().int().min(1),
  portfolioDrawdownBps: z.number().int(),
  portfolioImpactCents: CentsSchema,
  msciWorldDrawdownBps: z.number().int(),
  balanced6040DrawdownBps: z.number().int(),
  deltaVsMsciWorldBps: z.number().int(),
  deltaVsBalanced6040Bps: z.number().int(),
});
export type StressTestEpisodeSummaryRowDto = z.infer<
  typeof StressTestEpisodeSummaryRowDtoSchema
>;

export const StressTestSensitivityResultDtoSchema = z.object({
  shockBps: z.number().int().min(STRESS_SHOCK_MIN_BPS).max(STRESS_SHOCK_MAX_BPS),
  analyzedPortfolioCents: NonNegativeCentsSchema,
  estimatedImpactCents: CentsSchema,
  estimatedDrawdownBps: z.number().int(),
  postStressPortfolioCents: NonNegativeCentsSchema,
  topTwoLossShareBps: z.number().int().min(0),
  cashAccountsTotalCents: NonNegativeCentsSchema,
  sourceBreakdown: StressTestSourceBreakdownDtoSchema,
  buckets: z.array(StressTestBucketImpactDtoSchema),
  vehicles: z.array(StressTestVehicleImpactDtoSchema),
});
export type StressTestSensitivityResultDto = z.infer<
  typeof StressTestSensitivityResultDtoSchema
>;

export const StressTestCrisisReplayResultDtoSchema = z.object({
  activeEpisode: StressTestEpisodeDtoSchema,
  analyzedPortfolioCents: NonNegativeCentsSchema,
  estimatedImpactCents: CentsSchema,
  estimatedDrawdownBps: z.number().int(),
  postStressPortfolioCents: NonNegativeCentsSchema,
  deltaVsMsciWorldBps: z.number().int(),
  deltaVsBalanced6040Bps: z.number().int(),
  cashAccountsTotalCents: NonNegativeCentsSchema,
  sourceBreakdown: StressTestSourceBreakdownDtoSchema,
  buckets: z.array(StressTestBucketImpactDtoSchema),
  vehicles: z.array(StressTestVehicleImpactDtoSchema),
  episodeSummaries: z.array(StressTestEpisodeSummaryRowDtoSchema),
});
export type StressTestCrisisReplayResultDto = z.infer<
  typeof StressTestCrisisReplayResultDtoSchema
>;

export const EvaluateStressTestResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  hasData: z.boolean(),
  benchmarkSeriesSource: StressTestBenchmarkSeriesSourceSchema,
  excludedZeroValueVehiclesCount: z.number().int().min(0),
  negativeAccountsTotalCents: CentsSchema,
  warnings: z.array(z.string()),
  runway: StressTestRunwayDtoSchema,
  sensitivity: StressTestSensitivityResultDtoSchema,
  crisisReplay: StressTestCrisisReplayResultDtoSchema,
  episodes: z.array(StressTestEpisodeDtoSchema),
  proxyCatalog: z.array(StressTestProxyDefinitionDtoSchema),
});
export type EvaluateStressTestResponseDto = z.infer<
  typeof EvaluateStressTestResponseSchema
>;
