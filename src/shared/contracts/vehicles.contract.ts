import { z } from "zod";
import { KidRiskLevelSchema } from "./buckets.contract";
import {
  NonNegativeCentsSchema,
  OptionalYahooTickerInputSchema,
  YearMonthSchema,
} from "./common.contract";
import {
  PatrimonialBucketSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import { SaveManualXRayCompositionInputSchema } from "./xray.contract";

export { NonNegativeCentsSchema };

export const VEHICLE_DUPLICATE_ACTIVE_CODE = "VEHICLE_DUPLICATE_ACTIVE";
export const VEHICLE_DUPLICATE_ARCHIVED_CODE = "VEHICLE_DUPLICATE_ARCHIVED";

export const InfoUnitsSchema = z
  .string()
  .trim()
  .max(24, "Máximo 24 caracteres")
  .regex(/^\d{1,15}(?:\.\d{1,8})?$/, "Formato decimal inválido (ej. 12.3456)");

export const VehicleDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  yahooTicker: z.string().max(24).nullable(),
  type: VehicleTypeSchema,
  institution: z.string().min(1),
  initialValueCents: NonNegativeCentsSchema,
  currentValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  infoUpdatedAt: z.string().datetime().nullable(),
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  hasHistory: z.boolean(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type VehicleDto = z.infer<typeof VehicleDtoSchema>;

export const ListVehiclesQuerySchema = z.object({
  search: z.string().trim().max(100, "Máximo 100 caracteres").optional(),
  type: VehicleTypeSchema.optional(),
  institution: z.string().trim().max(100, "Máximo 100 caracteres").optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type ListVehiclesQuery = z.infer<typeof ListVehiclesQuerySchema>;

export const ListVehiclesResponseSchema = z.object({
  vehicles: z.array(VehicleDtoSchema),
  totalActiveValueCents: NonNegativeCentsSchema,
  availableInstitutions: z.array(z.string()),
});

export type ListVehiclesResponseDto = z.infer<
  typeof ListVehiclesResponseSchema
>;

export const CreateVehicleInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(100, "Máximo 100 caracteres"),
  isinOrTicker: z
    .string()
    .trim()
    .max(24, "Máximo 24 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null)),
  yahooTicker: OptionalYahooTickerInputSchema,
  type: VehicleTypeSchema,
  institution: z
    .string()
    .trim()
    .min(1, "La entidad es obligatoria")
    .max(80, "Máximo 80 caracteres"),
  initialValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: InfoUnitsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  bucketKey: PatrimonialBucketSchema.nullable().optional(),
  kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
  xrayComposition: SaveManualXRayCompositionInputSchema.optional(),
  allowArchivedDuplicate: z.boolean().optional(),
});

export type CreateVehicleInput = z.input<typeof CreateVehicleInputSchema>;

export const UpdateVehicleInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(100, "Máximo 100 caracteres")
      .optional(),
    isinOrTicker: z
      .string()
      .trim()
      .max(24, "Máximo 24 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v.toUpperCase() : null,
      ),
    yahooTicker: OptionalYahooTickerInputSchema,
    type: VehicleTypeSchema.optional(),
    institution: z
      .string()
      .trim()
      .min(1, "La entidad es obligatoria")
      .max(80, "Máximo 80 caracteres")
      .optional(),
    initialValueCents: NonNegativeCentsSchema.optional(),
    startMonth: YearMonthSchema.optional(),
    infoUnits: InfoUnitsSchema.nullable().optional(),
    infoUnitPriceCents: NonNegativeCentsSchema.nullable().optional(),
    bucketKey: PatrimonialBucketSchema.nullable().optional(),
    kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
    xrayComposition: SaveManualXRayCompositionInputSchema.optional(),
    allowArchivedDuplicate: z.boolean().optional(),
  })
  .refine(
    (data) =>
      Object.entries(data).some(
        ([key, value]) =>
          key !== "allowArchivedDuplicate" && value !== undefined,
      ),
    {
      message: "Debe proporcionar al menos un campo para actualizar",
    },
  );

export type UpdateVehicleInput = z.input<typeof UpdateVehicleInputSchema>;
