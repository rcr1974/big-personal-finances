import { z } from "zod";
import {
  AnnualReturnOriginSchema,
  InstrumentTypeSchema,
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
