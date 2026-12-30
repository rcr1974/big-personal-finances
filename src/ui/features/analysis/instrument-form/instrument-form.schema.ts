import { z } from "zod";
import { OptionalYahooTickerInputSchema } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type VehicleType,
} from "@/shared/contracts/enums.contract";
import {
  type AnalysisInstrumentDto,
  type CreateAnalysisInstrumentInput,
  CreateAnalysisInstrumentInputSchema,
} from "@/shared/contracts/instruments.contract";
import { INSTRUMENT_TYPE_OPTIONS } from "@/ui/components/domain/historical/historical-utils";

export const NO_LINKED_VEHICLE = "__none__";

export const VEHICLE_INSTRUMENT_TYPE_OPTIONS = INSTRUMENT_TYPE_OPTIONS.filter(
  (option): option is { readonly value: VehicleType; readonly label: string } =>
    option.value !== "index",
);

export type InstrumentFormMode = "vehicle" | "index";

export const InstrumentFormSchema = z
  .object({
    mode: z.enum(["vehicle", "index"]),
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(120, "Máximo 120 caracteres"),
    isinOrTicker: z.string().trim().max(40, "Máximo 40 caracteres"),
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
    type: InstrumentTypeSchema,
    linkedVehicleId: z.string(),
    notes: z.string().trim().max(500, "Máximo 500 caracteres"),
  })
  .superRefine((data, ctx) => {
    if (data.mode !== "vehicle") {
      return;
    }
    if (
      data.linkedVehicleId === "" ||
      data.linkedVehicleId === NO_LINKED_VEHICLE
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["linkedVehicleId"],
        message: "Selecciona un vehículo de tu Cartera",
      });
    }
    if (data.type === "index") {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Selecciona el tipo de vehículo de inversión",
      });
    }
  });

export type InstrumentFormValues = z.infer<typeof InstrumentFormSchema>;

export function getInstrumentFormDefaultValues(
  instrument: AnalysisInstrumentDto | null | undefined,
  defaultVehicleType = "fund",
): InstrumentFormValues {
  if (instrument !== null && instrument !== undefined) {
    return {
      mode: instrument.type === "index" ? "index" : "vehicle",
      name: instrument.name,
      isinOrTicker: instrument.isinOrTicker ?? "",
      yahooTicker: instrument.yahooTicker ?? "",
      type: instrument.type,
      linkedVehicleId: instrument.linkedVehicleId ?? NO_LINKED_VEHICLE,
      notes: instrument.notes ?? "",
    };
  }

  return {
    mode: "vehicle",
    name: "",
    isinOrTicker: "",
    yahooTicker: "",
    type: defaultVehicleType,
    linkedVehicleId: NO_LINKED_VEHICLE,
    notes: "",
  };
}

export function buildCreateAnalysisInstrumentPayload(
  values: InstrumentFormValues,
): CreateAnalysisInstrumentInput {
  const isIndex = values.mode === "index";
  return CreateAnalysisInstrumentInputSchema.parse({
    name: values.name,
    isinOrTicker: values.isinOrTicker.length > 0 ? values.isinOrTicker : null,
    yahooTicker: values.yahooTicker,
    type: isIndex ? "index" : values.type,
    linkedVehicleId: isIndex
      ? null
      : values.linkedVehicleId === NO_LINKED_VEHICLE
        ? null
        : values.linkedVehicleId,
    notes: values.notes.length > 0 ? values.notes : null,
  });
}
