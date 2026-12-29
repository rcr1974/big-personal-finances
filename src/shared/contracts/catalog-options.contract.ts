import { z } from "zod";

export const CatalogTypeSchema = z.enum(["account_type", "vehicle_type"]);
export type CatalogType = z.infer<typeof CatalogTypeSchema>;

export const RESERVED_CATALOG_KEYS = [
  "index",
  "liquidity",
  "all",
  "unassigned",
] as const;

const RESERVED_CATALOG_KEY_SET: ReadonlySet<string> = new Set(
  RESERVED_CATALOG_KEYS,
);

export const MAX_CATALOG_OPTIONS_PER_TYPE = 30;
export const MAX_CATALOG_LABEL_LENGTH = 40;
export const MAX_CATALOG_SHORT_LABEL_LENGTH = 20;
export const CATALOG_KEY_REGEX = /^[a-z][a-z0-9_]{1,39}$/;

export function isReservedCatalogKey(key: string): boolean {
  return RESERVED_CATALOG_KEY_SET.has(key);
}

export const CatalogKeySchema = z
  .string()
  .trim()
  .regex(
    CATALOG_KEY_REGEX,
    "La clave debe empezar por letra minúscula y contener solo a-z, 0-9 o _ (2–40 caracteres)",
  )
  .refine(
    (value) => !isReservedCatalogKey(value),
    "La clave está reservada para uso interno del sistema",
  );

export type CatalogKey = z.infer<typeof CatalogKeySchema>;

const CatalogLabelSchema = z
  .string()
  .trim()
  .min(1, "El nombre es obligatorio")
  .max(
    MAX_CATALOG_LABEL_LENGTH,
    `Máximo ${MAX_CATALOG_LABEL_LENGTH} caracteres`,
  );

const OptionalShortLabelInputSchema = z
  .string()
  .trim()
  .max(
    MAX_CATALOG_SHORT_LABEL_LENGTH,
    `Máximo ${MAX_CATALOG_SHORT_LABEL_LENGTH} caracteres`,
  )
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    if (value === null || value.length === 0) {
      return null;
    }
    return value;
  });

export const CatalogOptionDtoSchema = z.object({
  id: z.string().uuid(),
  catalogType: CatalogTypeSchema,
  key: CatalogKeySchema,
  label: CatalogLabelSchema,
  shortLabel: z.string().trim().min(1).max(MAX_CATALOG_SHORT_LABEL_LENGTH),
  sortOrder: z.number().int().min(0).max(10_000),
  isSystem: z.boolean(),
  isActive: z.boolean(),
  usageCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type CatalogOptionDto = z.infer<typeof CatalogOptionDtoSchema>;

export const ListCatalogOptionsResponseSchema = z.object({
  accountTypes: z.array(CatalogOptionDtoSchema),
  vehicleTypes: z.array(CatalogOptionDtoSchema),
});

export type ListCatalogOptionsResponseDto = z.infer<
  typeof ListCatalogOptionsResponseSchema
>;

export const CreateCatalogOptionInputSchema = z.object({
  catalogType: CatalogTypeSchema,
  label: CatalogLabelSchema,
  shortLabel: OptionalShortLabelInputSchema,
});

export type CreateCatalogOptionInput = z.input<
  typeof CreateCatalogOptionInputSchema
>;

export const UpdateCatalogOptionInputSchema = z
  .object({
    label: CatalogLabelSchema.optional(),
    shortLabel: OptionalShortLabelInputSchema,
    sortOrder: z
      .number()
      .int("El orden debe ser un número entero")
      .min(0, "El orden no puede ser negativo")
      .max(10_000, "El orden máximo es 10000")
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.label !== undefined ||
      data.shortLabel !== undefined ||
      data.sortOrder !== undefined ||
      data.isActive !== undefined,
    {
      message: "Debe proporcionar al menos un campo para actualizar",
    },
  );

export type UpdateCatalogOptionInput = z.input<
  typeof UpdateCatalogOptionInputSchema
>;

export const DeleteCatalogOptionResponseSchema = z.object({
  deleted: z.literal(true),
});

export type DeleteCatalogOptionResponseDto = z.infer<
  typeof DeleteCatalogOptionResponseSchema
>;
