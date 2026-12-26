import { z } from "zod";
import { OptionalYahooTickerInputSchema } from "./common.contract";
import {
  CsvConflictPolicySchema,
  InstrumentTypeSchema,
  WatchlistPortfolioFilterSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  InstrumentAnnualCellSchema,
  InstrumentComparisonSummarySchema,
  InstrumentDetailYearRowSchema,
  MonthlyCellDtoSchema,
} from "./instruments.contract";
import {
  AumMillionsSchema,
  createOptionalTextField,
  DividendYieldBpsSchema,
  isSafeHttpsUrl,
  SafeHttpsUrlSchema,
  TerBpsSchema,
  updateOptionalTextField,
  WatchlistLinkDtoSchema,
  WatchlistLinkInputSchema,
  WatchlistTagInputSchema,
  type ParsedWatchlistLinkInput,
  type WatchlistLinkDto,
  type WatchlistLinkInput,
} from "./watchlist-fields.contract";

export {
  AumMillionsSchema,
  DividendYieldBpsSchema,
  isSafeHttpsUrl,
  SafeHttpsUrlSchema,
  TerBpsSchema,
  WatchlistLinkDtoSchema,
  WatchlistLinkInputSchema,
  WatchlistTagInputSchema,
  type ParsedWatchlistLinkInput,
  type WatchlistLinkDto,
  type WatchlistLinkInput,
};

export const WatchlistInstrumentDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isin: z.string().max(20).nullable(),
  ticker: z.string().max(24).nullable(),
  yahooTicker: z.string().max(24).nullable(),
  morningstarId: z.string().max(32).nullable(),
  type: InstrumentTypeSchema,
  assetManager: z.string().max(100).nullable(),
  category: z.string().max(100).nullable(),
  aumMillions: AumMillionsSchema.nullable(),
  aumCurrency: z.string().max(12).nullable(),
  dividendYieldBps: DividendYieldBpsSchema.nullable(),
  terBps: TerBpsSchema.nullable(),
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkInstrumentName: z.string().nullable(),
  benchmarkLabel: z.string().max(120).nullable(),
  linkedVehicleId: z.string().uuid().nullable(),
  inPortfolio: z.boolean(),
  matchedVehicleId: z.string().uuid().nullable(),
  matchedVehicleName: z.string().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  description: z.string().max(2000).nullable(),
  notes: z.string().max(2000).nullable(),
  links: z.array(WatchlistLinkDtoSchema),
  tags: z.array(z.string()),
  annualYearsCount: z.number().int().min(0),
  monthlyRecordsCount: z.number().int().min(0),
  firstYear: AnalysisYearSchema.nullable(),
  lastYear: AnalysisYearSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WatchlistInstrumentDto = z.infer<
  typeof WatchlistInstrumentDtoSchema
>;

export const ListWatchlistInstrumentsResponseSchema = z.object({
  instruments: z.array(WatchlistInstrumentDtoSchema),
});

export type ListWatchlistInstrumentsResponseDto = z.infer<
  typeof ListWatchlistInstrumentsResponseSchema
>;

export const CreateWatchlistInstrumentInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  isin: createOptionalTextField(20, true),
  ticker: createOptionalTextField(24, true),
  yahooTicker: OptionalYahooTickerInputSchema,
  morningstarId: createOptionalTextField(32, true),
  type: InstrumentTypeSchema,
  assetManager: createOptionalTextField(100),
  category: createOptionalTextField(100),
  aumMillions: AumMillionsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  aumCurrency: createOptionalTextField(12, true),
  dividendYieldBps: DividendYieldBpsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  terBps: TerBpsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  benchmarkInstrumentId: z
    .string()
    .uuid("Identificador de benchmark no válido")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  benchmarkLabel: createOptionalTextField(120),
  linkedVehicleId: z
    .string()
    .uuid("Identificador de vehículo no válido")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  description: createOptionalTextField(2000),
  notes: createOptionalTextField(2000),
  links: z
    .array(WatchlistLinkInputSchema)
    .max(10, "Máximo 10 enlaces")
    .default([]),
  tags: z
    .array(WatchlistTagInputSchema)
    .max(15, "Máximo 15 etiquetas")
    .default([]),
});

export type CreateWatchlistInstrumentInput = z.input<
  typeof CreateWatchlistInstrumentInputSchema
>;

export const UpdateWatchlistInstrumentInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(120, "Máximo 120 caracteres")
      .optional(),
    isin: updateOptionalTextField(20, true),
    ticker: updateOptionalTextField(24, true),
    yahooTicker: OptionalYahooTickerInputSchema,
    morningstarId: updateOptionalTextField(32, true),
    type: InstrumentTypeSchema.optional(),
    assetManager: updateOptionalTextField(100),
    category: updateOptionalTextField(100),
    aumMillions: AumMillionsSchema.nullable().optional(),
    aumCurrency: updateOptionalTextField(12, true),
    dividendYieldBps: DividendYieldBpsSchema.nullable().optional(),
    terBps: TerBpsSchema.nullable().optional(),
    benchmarkInstrumentId: z
      .string()
      .uuid("Identificador de benchmark no válido")
      .nullable()
      .optional(),
    benchmarkLabel: updateOptionalTextField(120),
    linkedVehicleId: z
      .string()
      .uuid("Identificador de vehículo no válido")
      .nullable()
      .optional(),
    description: updateOptionalTextField(2000),
    notes: updateOptionalTextField(2000),
    links: z
      .array(WatchlistLinkInputSchema)
      .max(10, "Máximo 10 enlaces")
      .optional(),
    tags: z
      .array(WatchlistTagInputSchema)
      .max(15, "Máximo 15 etiquetas")
      .optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe indicar al menos un campo a actualizar",
  });

export type UpdateWatchlistInstrumentInput = z.input<
  typeof UpdateWatchlistInstrumentInputSchema
>;

export const WatchlistComparisonQuerySchema = z
  .object({
    fromYear: z.coerce.number().int().min(1900).max(2100).optional(),
    toYear: z.coerce.number().int().min(1900).max(2100).optional(),
    onlyCommonYears: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
    type: InstrumentTypeSchema.optional(),
    tag: z.string().trim().min(1).max(40).optional(),
    portfolioFilter: WatchlistPortfolioFilterSchema.default("all"),
  })
  .refine(
    (query) =>
      query.fromYear === undefined ||
      query.toYear === undefined ||
      query.fromYear <= query.toYear,
    {
      message: "El año inicial no puede ser mayor que el año final",
      path: ["fromYear"],
    },
  );

export type WatchlistComparisonQuery = z.output<
  typeof WatchlistComparisonQuerySchema
>;

export const WatchlistComparisonRowSchema = z.object({
  instrument: WatchlistInstrumentDtoSchema,
  cellsByYear: z.record(z.string(), InstrumentAnnualCellSchema),
  base100ByYear: z.record(z.string(), z.number().nullable()),
  summary: InstrumentComparisonSummarySchema,
});

export type WatchlistComparisonRowDto = z.infer<
  typeof WatchlistComparisonRowSchema
>;

export const WatchlistComparisonResponseSchema = z.object({
  years: z.array(AnalysisYearSchema),
  availableMinYear: AnalysisYearSchema.nullable(),
  availableMaxYear: AnalysisYearSchema.nullable(),
  onlyCommonYears: z.boolean(),
  commonYearsCount: z.number().int().min(0),
  availableTags: z.array(z.string()),
  rows: z.array(WatchlistComparisonRowSchema),
});

export type WatchlistComparisonResponseDto = z.infer<
  typeof WatchlistComparisonResponseSchema
>;

export const WatchlistDetailResponseSchema = z.object({
  instrument: WatchlistInstrumentDtoSchema,
  availableYears: z.array(AnalysisYearSchema),
  selectedYear: AnalysisYearSchema.nullable(),
  yearRows: z.array(InstrumentDetailYearRowSchema),
  selectedYearSeries: z.array(MonthlyCellDtoSchema),
  summary: InstrumentComparisonSummarySchema,
});

export type WatchlistDetailResponseDto = z.infer<
  typeof WatchlistDetailResponseSchema
>;

export const CopyWatchlistToAnalysisInputSchema = z.object({
  targetVehicleId: z.string().uuid("Identificador de vehículo no válido"),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  linkVehicle: z.boolean().default(true),
});

export type CopyWatchlistToAnalysisInput = z.input<
  typeof CopyWatchlistToAnalysisInputSchema
>;
export type ParsedCopyWatchlistToAnalysisInput = z.output<
  typeof CopyWatchlistToAnalysisInputSchema
>;

export const CopyWatchlistToAnalysisResponseSchema = z.object({
  analysisInstrumentId: z.string().uuid(),
  analysisInstrumentCreated: z.boolean(),
  annualCopiedCount: z.number().int().min(0),
  annualSkippedCount: z.number().int().min(0),
  monthlyCopiedCount: z.number().int().min(0),
  monthlySkippedCount: z.number().int().min(0),
});

export type CopyWatchlistToAnalysisResponseDto = z.infer<
  typeof CopyWatchlistToAnalysisResponseSchema
>;
