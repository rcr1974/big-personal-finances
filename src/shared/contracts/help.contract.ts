import { z } from "zod";

export const HELP_SECTION_GROUPS = [
  "overview",
  "daily_wealth",
  "planning",
  "market",
  "outputs_system",
] as const;

export const HelpSectionGroupSchema = z.enum(HELP_SECTION_GROUPS);
export type HelpSectionGroup = z.infer<typeof HelpSectionGroupSchema>;

export const HELP_SECTION_GROUP_LABELS: Readonly<
  Record<HelpSectionGroup, string>
> = {
  overview: "Vista global",
  daily_wealth: "Patrimonio diario",
  planning: "Planificación",
  market: "Mercado",
  outputs_system: "Salidas y sistema",
};

export const HELP_SECTION_IDS = [
  "dashboard",
  "monthly-close",
  "accounts",
  "portfolio",
  "transactions",
  "goals",
  "buckets",
  "stress-test",
  "retirement",
  "analysis",
  "watchlist",
  "reports",
  "settings",
] as const;

export const HelpSectionIdSchema = z.enum(HELP_SECTION_IDS);
export type HelpSectionId = z.infer<typeof HelpSectionIdSchema>;

export const HELP_CALCULATION_CATEGORIES = [
  "wealth_flow",
  "goals_buckets",
  "quantitative_market",
  "stress_retirement",
] as const;

export const HelpCalculationCategorySchema = z.enum(
  HELP_CALCULATION_CATEGORIES,
);
export type HelpCalculationCategory = z.infer<
  typeof HelpCalculationCategorySchema
>;

export const HELP_CALCULATION_CATEGORY_LABELS: Readonly<
  Record<HelpCalculationCategory, string>
> = {
  wealth_flow: "Patrimonio y flujo",
  goals_buckets: "Objetivos y cubos",
  quantitative_market: "Cuantitativa y mercado",
  stress_retirement: "Estrés y jubilación",
};

export const HELP_CALCULATION_IDS = [
  "balance-cascade",
  "savings-rate",
  "portfolio-carry-forward",
  "net-worth-distribution",
  "monthly-close-anomalies",
  "goals-pace",
  "buckets-rebalance-kid",
  "buckets-modified-dietz",
  "returns-compound-rule-2b",
  "drawdown-regimes",
  "risk-ratios",
  "benchmark-regression",
  "rolling-returns",
  "correlation-matrix",
  "xray-overlap",
  "dividends-analytics",
  "stress-sensitivity-runway",
  "stress-crisis-replay",
  "retirement-projection-mc",
] as const;

export const HelpCalculationIdSchema = z.enum(HELP_CALCULATION_IDS);
export type HelpCalculationId = z.infer<typeof HelpCalculationIdSchema>;

const NonEmptyTextSchema = z.string().trim().min(1);

export const HelpFieldRequirementSchema = z.enum([
  "Obligatorio",
  "Opcional",
  "Condicional",
  "Filtro",
  "Editable al vuelo",
  "Calculado",
  "Solo lectura",
]);
export type HelpFieldRequirement = z.infer<typeof HelpFieldRequirementSchema>;

export const HelpTipVariantSchema = z.enum(["info", "warning"]);
export type HelpTipVariant = z.infer<typeof HelpTipVariantSchema>;

export const HelpExampleRowEmphasisSchema = z.enum([
  "default",
  "positive",
  "negative",
  "brand",
]);
export type HelpExampleRowEmphasis = z.infer<
  typeof HelpExampleRowEmphasisSchema
>;

export const HelpSectionOptionSchema = z.object({
  title: NonEmptyTextSchema,
  badge: NonEmptyTextSchema.optional(),
  summary: NonEmptyTextSchema,
  details: z.array(NonEmptyTextSchema).min(1),
});
export type HelpSectionOption = z.infer<typeof HelpSectionOptionSchema>;

export const HelpFieldDocSchema = z.object({
  name: NonEmptyTextSchema,
  requirement: HelpFieldRequirementSchema,
  description: NonEmptyTextSchema,
  rule: NonEmptyTextSchema.optional(),
});
export type HelpFieldDoc = z.infer<typeof HelpFieldDocSchema>;

export const HelpWorkflowStepSchema = z.object({
  title: NonEmptyTextSchema,
  description: NonEmptyTextSchema,
});
export type HelpWorkflowStep = z.infer<typeof HelpWorkflowStepSchema>;

export const HelpKpiOrChartSchema = z.object({
  name: NonEmptyTextSchema,
  description: NonEmptyTextSchema,
});
export type HelpKpiOrChart = z.infer<typeof HelpKpiOrChartSchema>;

export const HelpTipSchema = z.object({
  variant: HelpTipVariantSchema,
  title: NonEmptyTextSchema,
  body: NonEmptyTextSchema,
});
export type HelpTip = z.infer<typeof HelpTipSchema>;

export const HelpSectionEntrySchema = z.object({
  id: HelpSectionIdSchema,
  group: HelpSectionGroupSchema,
  title: NonEmptyTextSchema,
  shortLabel: NonEmptyTextSchema,
  appRoute: z
    .string()
    .trim()
    .regex(/^\/[a-z0-9\-/]*$/, "La ruta de la aplicación debe comenzar por '/'"),
  summary: NonEmptyTextSchema,
  whenToUse: NonEmptyTextSchema,
  workflowSteps: z.array(HelpWorkflowStepSchema).min(1),
  options: z.array(HelpSectionOptionSchema).min(1),
  fields: z.array(HelpFieldDocSchema).min(1),
  kpisAndCharts: z.array(HelpKpiOrChartSchema).optional(),
  calculationIds: z.array(HelpCalculationIdSchema),
  tips: z.array(HelpTipSchema).min(1),
  keywords: z.array(NonEmptyTextSchema).min(1),
});
export type HelpSectionEntry = z.infer<typeof HelpSectionEntrySchema>;

export const HelpFormulaLegendItemSchema = z.object({
  symbol: NonEmptyTextSchema,
  meaning: NonEmptyTextSchema,
});
export type HelpFormulaLegendItem = z.infer<typeof HelpFormulaLegendItemSchema>;

export const HelpNumericExampleRowSchema = z.object({
  label: NonEmptyTextSchema,
  value: NonEmptyTextSchema,
  emphasis: HelpExampleRowEmphasisSchema.optional(),
});
export type HelpNumericExampleRow = z.infer<typeof HelpNumericExampleRowSchema>;

export const HelpNumericExampleSchema = z.object({
  title: NonEmptyTextSchema,
  rows: z.array(HelpNumericExampleRowSchema).min(1),
  takeaway: NonEmptyTextSchema,
});
export type HelpNumericExample = z.infer<typeof HelpNumericExampleSchema>;

export const HelpCalculationEntrySchema = z.object({
  id: HelpCalculationIdSchema,
  category: HelpCalculationCategorySchema,
  title: NonEmptyTextSchema,
  shortSummary: NonEmptyTextSchema,
  precisionBadge: NonEmptyTextSchema,
  whatItMeasures: NonEmptyTextSchema,
  formula: NonEmptyTextSchema,
  formulaLegend: z.array(HelpFormulaLegendItemSchema).min(1),
  steps: z.array(NonEmptyTextSchema).min(1),
  numericExample: HelpNumericExampleSchema,
  edgeCases: z.array(NonEmptyTextSchema).min(1),
  relatedSections: z.array(HelpSectionIdSchema).min(1),
  keywords: z.array(NonEmptyTextSchema).min(1),
});
export type HelpCalculationEntry = z.infer<typeof HelpCalculationEntrySchema>;
