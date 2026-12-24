import { z } from "zod";
import {
  OptionalYahooTickerInputSchema,
  YearMonthSchema,
} from "./common.contract";
import {
  AnnualReturnOriginSchema,
  CsvConflictPolicySchema,
  CsvDetectedFormatSchema,
  CsvGranularitySchema,
  CsvPreviewRowStatusSchema,
  InstrumentTypeSchema,
  MonthlyReturnOriginSchema,
  ReturnSourceSchema,
} from "./enums.contract";

export const AnalysisYearSchema = z
  .number()
  .int("El año debe ser un número entero")
  .min(1900, "Año mínimo 1900")
  .max(2100, "Año máximo 2100");

export const ReturnBpsSchema = z
  .number()
  .int("La rentabilidad en puntos básicos debe ser entera")
  .min(-10000, "Rentabilidad mínima -100,00%")
  .max(1000000, "Rentabilidad máxima +10.000,00%");

export const AnalysisInstrumentDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isinOrTicker: z.string().max(40).nullable(),
  yahooTicker: z.string().max(24).nullable(),
  type: InstrumentTypeSchema,
  linkedVehicleId: z.string().uuid().nullable(),
  linkedVehicleName: z.string().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  notes: z.string().max(500).nullable(),
  annualYearsCount: z.number().int().min(0),
  monthlyRecordsCount: z.number().int().min(0),
  firstYear: AnalysisYearSchema.nullable(),
  lastYear: AnalysisYearSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type AnalysisInstrumentDto = z.infer<typeof AnalysisInstrumentDtoSchema>;

export const ListAnalysisInstrumentsResponseSchema = z.object({
  instruments: z.array(AnalysisInstrumentDtoSchema),
});

export type ListAnalysisInstrumentsResponseDto = z.infer<
  typeof ListAnalysisInstrumentsResponseSchema
>;

export const CreateAnalysisInstrumentInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  isinOrTicker: z
    .string()
    .trim()
    .max(40, "Máximo 40 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  yahooTicker: OptionalYahooTickerInputSchema,
  type: InstrumentTypeSchema,
  linkedVehicleId: z
    .string()
    .uuid("Identificador de vehículo no válido")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  notes: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
});

export type CreateAnalysisInstrumentInput = z.input<
  typeof CreateAnalysisInstrumentInputSchema
>;

export const UpdateAnalysisInstrumentInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(120, "Máximo 120 caracteres")
      .optional(),
    isinOrTicker: z
      .string()
      .trim()
      .max(40, "Máximo 40 caracteres")
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    yahooTicker: OptionalYahooTickerInputSchema,
    type: InstrumentTypeSchema.optional(),
    linkedVehicleId: z
      .string()
      .uuid("Identificador de vehículo no válido")
      .nullable()
      .optional(),
    notes: z
      .string()
      .trim()
      .max(500, "Máximo 500 caracteres")
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe indicar al menos un campo a actualizar",
  });

export type UpdateAnalysisInstrumentInput = z.input<
  typeof UpdateAnalysisInstrumentInputSchema
>;

export const UpsertAnnualReturnEntryInputSchema = z.object({
  year: AnalysisYearSchema,
  returnBps: ReturnBpsSchema,
});

export const UpsertAnnualReturnsInputSchema = z
  .object({
    entries: z.array(UpsertAnnualReturnEntryInputSchema).max(200).default([]),
    deletions: z.array(AnalysisYearSchema).max(200).default([]),
  })
  .refine((data) => data.entries.length > 0 || data.deletions.length > 0, {
    message: "Debe incluir al menos un año a guardar o eliminar",
  });

export type UpsertAnnualReturnsInput = z.input<
  typeof UpsertAnnualReturnsInputSchema
>;
export type ParsedUpsertAnnualReturnsInput = z.output<
  typeof UpsertAnnualReturnsInputSchema
>;

export const UpsertAnnualReturnsResponseSchema = z.object({
  instrumentId: z.string().uuid(),
  upsertedCount: z.number().int().min(0),
  deletedCount: z.number().int().min(0),
});

export type UpsertAnnualReturnsResponseDto = z.infer<
  typeof UpsertAnnualReturnsResponseSchema
>;

export const UpsertAnnualReturnsByYearEntryInputSchema = z.object({
  instrumentId: z.string().uuid("Identificador de instrumento no válido"),
  returnBps: ReturnBpsSchema,
});

export const UpsertAnnualReturnsByYearInputSchema = z.object({
  year: AnalysisYearSchema,
  entries: z
    .array(UpsertAnnualReturnsByYearEntryInputSchema)
    .min(1, "Debe incluir al menos un instrumento")
    .max(200),
});

export type UpsertAnnualReturnsByYearInput = z.input<
  typeof UpsertAnnualReturnsByYearInputSchema
>;

export const UpsertAnnualReturnsByYearResponseSchema = z.object({
  year: AnalysisYearSchema,
  upsertedCount: z.number().int().min(0),
});

export type UpsertAnnualReturnsByYearResponseDto = z.infer<
  typeof UpsertAnnualReturnsByYearResponseSchema
>;

export const ComparisonQuerySchema = z
  .object({
    fromYear: z.coerce.number().int().min(1900).max(2100).optional(),
    toYear: z.coerce.number().int().min(1900).max(2100).optional(),
    onlyCommonYears: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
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

export type ComparisonQuery = z.output<typeof ComparisonQuerySchema>;

export const InstrumentAnnualCellSchema = z.object({
  year: AnalysisYearSchema,
  returnBps: ReturnBpsSchema.nullable(),
  origin: AnnualReturnOriginSchema,
  source: ReturnSourceSchema.nullable(),
});

export type InstrumentAnnualCellDto = z.infer<typeof InstrumentAnnualCellSchema>;

export const InstrumentComparisonSummarySchema = z.object({
  yearsWithData: z.number().int().min(0),
  positiveYearsCount: z.number().int().min(0),
  cagrBps: ReturnBpsSchema.nullable(),
  bestYear: z
    .object({ year: AnalysisYearSchema, returnBps: ReturnBpsSchema })
    .nullable(),
  worstYear: z
    .object({ year: AnalysisYearSchema, returnBps: ReturnBpsSchema })
    .nullable(),
  positiveYearsRatio: z.number().min(0).max(1).nullable(),
});

export type InstrumentComparisonSummaryDto = z.infer<
  typeof InstrumentComparisonSummarySchema
>;

export const InstrumentComparisonRowSchema = z.object({
  instrument: AnalysisInstrumentDtoSchema,
  cellsByYear: z.record(z.string(), InstrumentAnnualCellSchema),
  base100ByYear: z.record(z.string(), z.number().nullable()),
  summary: InstrumentComparisonSummarySchema,
});

export type InstrumentComparisonRowDto = z.infer<
  typeof InstrumentComparisonRowSchema
>;

export const InstrumentComparisonResponseSchema = z.object({
  years: z.array(AnalysisYearSchema),
  availableMinYear: AnalysisYearSchema.nullable(),
  availableMaxYear: AnalysisYearSchema.nullable(),
  onlyCommonYears: z.boolean(),
  commonYearsCount: z.number().int().min(0),
  rows: z.array(InstrumentComparisonRowSchema),
});

export type InstrumentComparisonResponseDto = z.infer<
  typeof InstrumentComparisonResponseSchema
>;

export const ClosePriceTextSchema = z
  .string()
  .max(22, "Precio decimal demasiado largo")
  .regex(
    /^\d{1,15}(?:\.\d{1,6})?$/,
    "Precio decimal positivo inválido (máx. 15 dígitos enteros y 6 decimales)",
  )
  .refine((value) => /[1-9]/.test(value), "El precio debe ser mayor que cero");

export const UpsertMonthlyReturnEntryInputSchema = z
  .object({
    yearMonth: YearMonthSchema,
    closePrice: ClosePriceTextSchema.nullable()
      .optional()
      .transform((value) => value ?? null),
    returnBps: ReturnBpsSchema.nullable()
      .optional()
      .transform((value) => value ?? null),
  })
  .refine(
    (item) => item.closePrice !== null || item.returnBps !== null,
    "Cada mes debe incluir precio de cierre (Último) o variación (%)",
  );

export const UpsertMonthlyReturnsInputSchema = z
  .object({
    entries: z
      .array(UpsertMonthlyReturnEntryInputSchema)
      .max(2400)
      .default([]),
    deletions: z.array(YearMonthSchema).max(2400).default([]),
  })
  .refine((data) => data.entries.length > 0 || data.deletions.length > 0, {
    message: "Debe incluir al menos un mes a guardar o eliminar",
  });

export type UpsertMonthlyReturnsInput = z.input<
  typeof UpsertMonthlyReturnsInputSchema
>;
export type ParsedUpsertMonthlyReturnsInput = z.output<
  typeof UpsertMonthlyReturnsInputSchema
>;

export const UpsertMonthlyReturnsResponseSchema = z.object({
  instrumentId: z.string().uuid(),
  upsertedCount: z.number().int().min(0),
  deletedCount: z.number().int().min(0),
});

export type UpsertMonthlyReturnsResponseDto = z.infer<
  typeof UpsertMonthlyReturnsResponseSchema
>;

export const CsvImportPreviewInputSchema = z.object({
  granularity: CsvGranularitySchema.default("auto"),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  csvContent: z
    .string()
    .min(1, "El contenido CSV está vacío")
    .max(900_000, "El contenido CSV excede el tamaño máximo permitido"),
});

export type CsvImportPreviewInput = z.input<typeof CsvImportPreviewInputSchema>;

export const CsvImportApplyInputSchema = z.object({
  granularity: z.enum(["annual", "monthly"]),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  csvContent: z
    .string()
    .min(1, "El contenido CSV está vacío")
    .max(900_000, "El contenido CSV excede el tamaño máximo permitido"),
});

export type CsvImportApplyInput = z.input<typeof CsvImportApplyInputSchema>;

export const CsvPreviewRowSchema = z.object({
  lineNumber: z.number().int().min(1),
  period: z.string(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  status: CsvPreviewRowStatusSchema,
  existingSource: ReturnSourceSchema.nullable(),
  errorMessage: z.string().nullable(),
});

export type CsvPreviewRowDto = z.infer<typeof CsvPreviewRowSchema>;

export const CsvImportPreviewResponseSchema = z.object({
  isValid: z.boolean(),
  detectedFormat: CsvDetectedFormatSchema.nullable(),
  detectedGranularity: z.enum(["annual", "monthly"]).nullable(),
  totalDataRows: z.number().int().min(0),
  validCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  overwriteCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  ignoredEmptyCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  rows: z.array(CsvPreviewRowSchema),
  errors: z.array(z.string()),
});

export type CsvImportPreviewResponseDto = z.infer<
  typeof CsvImportPreviewResponseSchema
>;

export const CsvImportApplyResponseSchema = z.object({
  importedCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  ignoredEmptyCount: z.number().int().min(0),
  granularity: z.enum(["annual", "monthly"]),
});

export type CsvImportApplyResponseDto = z.infer<
  typeof CsvImportApplyResponseSchema
>;

export const InstrumentDetailQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100).optional(),
});

export type InstrumentDetailQuery = z.output<
  typeof InstrumentDetailQuerySchema
>;

export const MonthlyCellDtoSchema = z.object({
  month: z.number().int().min(1).max(12),
  yearMonth: YearMonthSchema,
  closePrice: ClosePriceTextSchema.nullable(),
  storedReturnBps: ReturnBpsSchema.nullable(),
  effectiveReturnBps: ReturnBpsSchema.nullable(),
  returnOrigin: MonthlyReturnOriginSchema,
  source: ReturnSourceSchema.nullable(),
});

export type MonthlyCellDto = z.infer<typeof MonthlyCellDtoSchema>;

export const InstrumentDetailYearRowSchema = z.object({
  year: AnalysisYearSchema,
  months: z.array(MonthlyCellDtoSchema).length(12),
  explicitAnnualReturnBps: ReturnBpsSchema.nullable(),
  explicitAnnualSource: ReturnSourceSchema.nullable(),
  effectiveAnnualReturnBps: ReturnBpsSchema.nullable(),
  annualOrigin: AnnualReturnOriginSchema,
  monthsWithReturnCount: z.number().int().min(0).max(12),
});

export type InstrumentDetailYearRowDto = z.infer<
  typeof InstrumentDetailYearRowSchema
>;

export const InstrumentDetailResponseSchema = z.object({
  instrument: AnalysisInstrumentDtoSchema,
  availableYears: z.array(AnalysisYearSchema),
  selectedYear: AnalysisYearSchema.nullable(),
  yearRows: z.array(InstrumentDetailYearRowSchema),
  selectedYearSeries: z.array(MonthlyCellDtoSchema),
  summary: InstrumentComparisonSummarySchema,
});

export type InstrumentDetailResponseDto = z.infer<
  typeof InstrumentDetailResponseSchema
>;
