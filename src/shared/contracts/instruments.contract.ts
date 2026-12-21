import { z } from "zod";
import { InstrumentTypeSchema } from "./enums.contract";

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
