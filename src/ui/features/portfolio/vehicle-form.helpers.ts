import { z } from "zod";
import { KidRiskLevelSchema } from "@/shared/contracts/buckets.contract";
import {
  OptionalYahooTickerInputSchema,
  YearMonthSchema,
} from "@/shared/contracts/common.contract";
import {
  PatrimonialBucketSchema,
  VehicleTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  type UpsertValuationInput,
  UpsertValuationInputSchema,
  type ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import {
  type CreateVehicleInput,
  CreateVehicleInputSchema,
  InfoUnitsSchema,
  NonNegativeCentsSchema,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import type { SaveManualXRayCompositionInput } from "@/shared/contracts/xray.contract";
import {
  getCurrentYearMonth,
  normalizeInfoUnitsInput,
} from "@/ui/features/portfolio/utils";

const InfoUnitsInputFieldSchema = z.string().superRefine((raw, ctx) => {
  const normalized = normalizeInfoUnitsInput(raw);
  if (normalized === null) {
    return;
  }
  const parsed = InfoUnitsSchema.safeParse(normalized);
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      message:
        parsed.error.issues[0]?.message ??
        "Formato decimal inválido (ej. 12.3456)",
    });
  }
});

export const VehicleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(100, "Máximo 100 caracteres"),
  isinOrTicker: z.string().trim().max(24, "Máximo 24 caracteres"),
  yahooTicker: z.string().superRefine((raw, ctx) => {
    const parsed = OptionalYahooTickerInputSchema.safeParse(raw);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        message:
          parsed.error.issues[0]?.message ??
          "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F)",
      });
    }
  }),
  type: VehicleTypeSchema,
  institution: z
    .string()
    .trim()
    .min(1, "La entidad es obligatoria")
    .max(80, "Máximo 80 caracteres"),
  initialValueCents: z
    .number({
      error: (issue) =>
        issue.input === undefined
          ? "El valor inicial es obligatorio"
          : "Introduce un importe válido",
    })
    .int("El importe debe ser un entero en céntimos")
    .min(0, "El importe no puede ser negativo"),
  startMonth: YearMonthSchema,
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  infoUnitsInput: InfoUnitsInputFieldSchema,
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
});

export type VehicleFormValues = z.infer<typeof VehicleFormSchema>;

export function getVehicleFormDefaults(
  vehicle: VehicleDto | null | undefined,
  defaultType = "fund",
): VehicleFormValues {
  if (vehicle !== null && vehicle !== undefined) {
    return {
      name: vehicle.name,
      isinOrTicker: vehicle.isinOrTicker ?? "",
      yahooTicker: vehicle.yahooTicker ?? "",
      type: vehicle.type,
      institution: vehicle.institution,
      initialValueCents: vehicle.initialValueCents,
      startMonth: vehicle.startMonth,
      bucketKey: vehicle.bucketKey,
      kidRiskLevel: vehicle.kidRiskLevel,
      infoUnitsInput: vehicle.infoUnits ?? "",
      infoUnitPriceCents: vehicle.infoUnitPriceCents,
    };
  }

  return {
    name: "",
    isinOrTicker: "",
    yahooTicker: "",
    type: defaultType,
    institution: "",
    initialValueCents: 0,
    startMonth: getCurrentYearMonth(),
    bucketKey: null,
    kidRiskLevel: null,
    infoUnitsInput: "",
    infoUnitPriceCents: null,
  };
}

export function buildCreateVehiclePayload(
  values: VehicleFormValues,
  xrayComposition?: SaveManualXRayCompositionInput,
): CreateVehicleInput {
  return CreateVehicleInputSchema.parse({
    name: values.name,
    isinOrTicker:
      values.isinOrTicker.length > 0 ? values.isinOrTicker : null,
    yahooTicker: values.yahooTicker,
    type: values.type,
    institution: values.institution,
    initialValueCents: values.initialValueCents,
    startMonth: values.startMonth,
    infoUnits: normalizeInfoUnitsInput(values.infoUnitsInput),
    infoUnitPriceCents: values.infoUnitPriceCents,
    bucketKey: values.bucketKey,
    kidRiskLevel: values.kidRiskLevel,
    ...(xrayComposition !== undefined ? { xrayComposition } : {}),
  });
}

export function createValuationFormSchema(startMonth: string) {
  return z.object({
    yearMonth: YearMonthSchema.refine((value) => value >= startMonth, {
      message: `El mes no puede ser anterior al inicio del vehículo (${startMonth})`,
    }),
    totalValueCents: z
      .number({
        error: "Introduce un importe válido",
      })
      .int("El importe debe ser un entero en céntimos")
      .min(0, "El importe no puede ser negativo"),
    infoUnitsInput: InfoUnitsInputFieldSchema,
    infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  });
}

export type ValuationFormValues = z.infer<
  ReturnType<typeof createValuationFormSchema>
>;

export interface ValuationDefaultsParams {
  vehicle: VehicleDto | null;
  initialValuation: ValuationDto | null;
  currentValueCents: number | undefined;
  defaultYearMonth: string | undefined;
}

export function getValuationFormDefaults({
  vehicle,
  initialValuation,
  currentValueCents,
  defaultYearMonth,
}: ValuationDefaultsParams): ValuationFormValues {
  if (initialValuation !== null) {
    return {
      yearMonth: initialValuation.yearMonth,
      totalValueCents: initialValuation.totalValueCents,
      infoUnitsInput: initialValuation.infoUnits ?? "",
      infoUnitPriceCents: initialValuation.infoUnitPriceCents,
    };
  }

  const fallbackMonth = defaultYearMonth ?? getCurrentYearMonth();
  const safeMonth =
    vehicle !== null && fallbackMonth < vehicle.startMonth
      ? vehicle.startMonth
      : fallbackMonth;

  return {
    yearMonth: safeMonth,
    totalValueCents: currentValueCents ?? vehicle?.currentValueCents ?? 0,
    infoUnitsInput: vehicle?.infoUnits ?? "",
    infoUnitPriceCents: vehicle?.infoUnitPriceCents ?? null,
  };
}

export function buildUpsertValuationInput(
  values: ValuationFormValues,
): UpsertValuationInput {
  return UpsertValuationInputSchema.parse({
    totalValueCents: values.totalValueCents,
    infoUnits: normalizeInfoUnitsInput(values.infoUnitsInput),
    infoUnitPriceCents: values.infoUnitPriceCents,
  });
}
