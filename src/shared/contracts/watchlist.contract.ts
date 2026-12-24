import { z } from "zod";
import { OptionalYahooTickerInputSchema } from "./common.contract";
import {
  CsvConflictPolicySchema,
  InstrumentTypeSchema,
  WatchlistLinkProviderSchema,
  WatchlistPortfolioFilterSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  InstrumentAnnualCellSchema,
  InstrumentComparisonSummarySchema,
  InstrumentDetailYearRowSchema,
  MonthlyCellDtoSchema,
} from "./instruments.contract";

export const TerBpsSchema = z
  .number()
  .int("El TER en puntos básicos debe ser entero")
  .min(0, "El TER no puede ser negativo")
  .max(10000, "El TER no puede superar el 100,00%");

function hasWhitespaceOrControlChar(value: string): boolean {
  if (/\s/.test(value)) {
    return true;
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function isSafeHttpsUrl(raw: string): boolean {
  if (raw.length === 0 || raw.length > 500 || hasWhitespaceOrControlChar(raw)) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.length > 0 &&
      parsed.username === "" &&
      parsed.password === ""
    );
  } catch {
    return false;
  }
}

export const SafeHttpsUrlSchema = z
  .string()
  .trim()
  .min(1, "La URL es obligatoria")
  .max(500, "Máximo 500 caracteres")
  .refine(
    (raw) => isSafeHttpsUrl(raw),
    "Debe ser una URL válida que empiece por https://",
  );

export const WatchlistLinkInputSchema = z.object({
  provider: WatchlistLinkProviderSchema,
  label: z
    .string()
    .trim()
    .min(1, "La etiqueta es obligatoria")
    .max(60, "Máximo 60 caracteres"),
  url: SafeHttpsUrlSchema,
});

export type WatchlistLinkInput = z.input<typeof WatchlistLinkInputSchema>;
export type ParsedWatchlistLinkInput = z.output<
  typeof WatchlistLinkInputSchema
>;

export const WatchlistLinkDtoSchema = WatchlistLinkInputSchema.extend({
  id: z.string().uuid(),
  sortOrder: z.number().int().min(0),
});

export type WatchlistLinkDto = z.infer<typeof WatchlistLinkDtoSchema>;

export const WatchlistTagInputSchema = z
  .string()
  .trim()
  .min(1, "La etiqueta no puede estar vacía")
  .max(40, "Máximo 40 caracteres por etiqueta")
  .transform((value) => value.replace(/\s+/g, " "));

export const WatchlistInstrumentDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isin: z.string().max(20).nullable(),
  ticker: z.string().max(24).nullable(),
  yahooTicker: z.string().max(24).nullable(),
  morningstarId: z.string().max(32).nullable(),
  type: InstrumentTypeSchema,
  assetManager: z.string().max(100).nullable(),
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
  isin: z
    .string()
    .trim()
    .max(20, "Máximo 20 caracteres")
    .nullable()
    .optional()
    .transform((v) =>
      v === undefined || v === null || v === "" ? null : v.toUpperCase(),
    ),
  ticker: z
    .string()
    .trim()
    .max(24, "Máximo 24 caracteres")
    .nullable()
    .optional()
    .transform((v) =>
      v === undefined || v === null || v === "" ? null : v.toUpperCase(),
    ),
  yahooTicker: OptionalYahooTickerInputSchema,
  morningstarId: z
    .string()
    .trim()
    .max(32, "Máximo 32 caracteres")
    .nullable()
    .optional()
    .transform((v) =>
      v === undefined || v === null || v === "" ? null : v.toUpperCase(),
    ),
  type: InstrumentTypeSchema,
  assetManager: z
    .string()
    .trim()
    .max(100, "Máximo 100 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v)),
  terBps: TerBpsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  benchmarkInstrumentId: z
    .string()
    .uuid("Identificador de benchmark no válido")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  benchmarkLabel: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v)),
  linkedVehicleId: z
    .string()
    .uuid("Identificador de vehículo no válido")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  description: z
    .string()
    .trim()
    .max(2000, "Máximo 2000 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v)),
  notes: z
    .string()
    .trim()
    .max(2000, "Máximo 2000 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null || v === "" ? null : v)),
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
    isin: z
      .string()
      .trim()
      .max(20, "Máximo 20 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v.toUpperCase(),
      ),
    ticker: z
      .string()
      .trim()
      .max(24, "Máximo 24 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v.toUpperCase(),
      ),
    yahooTicker: OptionalYahooTickerInputSchema,
    morningstarId: z
      .string()
      .trim()
      .max(32, "Máximo 32 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v.toUpperCase(),
      ),
    type: InstrumentTypeSchema.optional(),
    assetManager: z
      .string()
      .trim()
      .max(100, "Máximo 100 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v,
      ),
    terBps: TerBpsSchema.nullable().optional(),
    benchmarkInstrumentId: z
      .string()
      .uuid("Identificador de benchmark no válido")
      .nullable()
      .optional(),
    benchmarkLabel: z
      .string()
      .trim()
      .max(120, "Máximo 120 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v,
      ),
    linkedVehicleId: z
      .string()
      .uuid("Identificador de vehículo no válido")
      .nullable()
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, "Máximo 2000 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v,
      ),
    notes: z
      .string()
      .trim()
      .max(2000, "Máximo 2000 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === null || v === "" ? null : v,
      ),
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
