import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";

export const ValuationDtoSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  monthlyChangeCents: CentsSchema.nullable(),
  monthlyChangeRatio: z.number().nullable(),
  updatedAt: z.string().datetime(),
});

export type ValuationDto = z.infer<typeof ValuationDtoSchema>;

export const UpsertValuationInputSchema = z.object({
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
});

export type UpsertValuationInput = z.input<typeof UpsertValuationInputSchema>;
