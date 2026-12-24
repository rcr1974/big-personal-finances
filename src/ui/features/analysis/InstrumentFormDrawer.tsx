import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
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
import { useVehicles } from "@/ui/api/vehicles.api";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { INSTRUMENT_TYPE_OPTIONS } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Textarea } from "@/ui/components/ui/textarea";
import { cn } from "@/ui/lib/utils";

const NO_LINKED_VEHICLE = "__none__";
const FORM_ID = "analysis-instrument-form";

const VEHICLE_INSTRUMENT_TYPE_OPTIONS = INSTRUMENT_TYPE_OPTIONS.filter(
  (option): option is { readonly value: VehicleType; readonly label: string } =>
    option.value !== "index",
);

type InstrumentFormMode = "vehicle" | "index";

const InstrumentFormSchema = z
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
    if (data.mode === "vehicle") {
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
    }
  });

type InstrumentFormValues = z.infer<typeof InstrumentFormSchema>;

function getDefaultValues(
  instrument: AnalysisInstrumentDto | null | undefined,
): InstrumentFormValues {
  if (instrument !== null && instrument !== undefined) {
    const mode: InstrumentFormMode =
      instrument.type === "index" ? "index" : "vehicle";
    return {
      mode,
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
    type: "fund",
    linkedVehicleId: NO_LINKED_VEHICLE,
    notes: "",
  };
}

export interface InstrumentFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument?: AnalysisInstrumentDto | null;
  usedVehicleIds?: readonly string[];
  onSubmit: (values: CreateAnalysisInstrumentInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function InstrumentFormDrawer({
  open,
  onOpenChange,
  instrument = null,
  usedVehicleIds = [],
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: InstrumentFormDrawerProps) {
  const isEditing = instrument !== null;

  const vehiclesQuery = useVehicles(
    { includeArchived: true },
    { enabled: open },
  );

  const lastAutoFilledRef = useRef<{
    name: string;
    isinOrTicker: string;
    yahooTicker: string;
  } | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    getValues,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<InstrumentFormValues>({
    resolver: zodResolver(InstrumentFormSchema),
    defaultValues: getDefaultValues(instrument),
  });

  useEffect(() => {
    if (open) {
      lastAutoFilledRef.current = null;
      reset(getDefaultValues(instrument));
    }
  }, [open, instrument, reset]);

  const mode = watch("mode");
  const isIndexMode = mode === "index";

  const availableVehicles = useMemo(() => {
    const allVehicles = vehiclesQuery.data?.vehicles ?? [];
    const usedSet = new Set(usedVehicleIds);
    const currentVehicleId = instrument?.linkedVehicleId ?? null;
    return allVehicles.filter(
      (vehicle) =>
        !usedSet.has(vehicle.id) || vehicle.id === currentVehicleId,
    );
  }, [vehiclesQuery.data?.vehicles, usedVehicleIds, instrument]);

  function handleModeChange(nextMode: InstrumentFormMode) {
    if (isEditing || nextMode === mode) {
      return;
    }
    setValue("mode", nextMode, { shouldValidate: false });
    clearErrors();
    if (nextMode === "index") {
      setValue("type", "index", { shouldValidate: false });
      setValue("linkedVehicleId", NO_LINKED_VEHICLE, {
        shouldValidate: false,
      });
    } else {
      setValue("type", "fund", { shouldValidate: false });
      setValue("linkedVehicleId", NO_LINKED_VEHICLE, {
        shouldValidate: false,
      });
    }
  }

  function handleSelectVehicle(vehicleId: string) {
    setValue("linkedVehicleId", vehicleId, { shouldValidate: true });
    const selectedVehicle = availableVehicles.find((v) => v.id === vehicleId);
    if (selectedVehicle !== undefined && !isEditing) {
      const currentName = getValues("name").trim();
      const currentIsin = getValues("isinOrTicker").trim();
      const currentYahooTicker = getValues("yahooTicker").trim();
      const prevAuto = lastAutoFilledRef.current;

      if (currentName.length === 0 || currentName === prevAuto?.name) {
        setValue("name", selectedVehicle.name, { shouldValidate: true });
      }
      if (currentIsin.length === 0 || currentIsin === prevAuto?.isinOrTicker) {
        setValue("isinOrTicker", selectedVehicle.isinOrTicker ?? "", {
          shouldValidate: false,
        });
      }
      if (
        currentYahooTicker.length === 0 ||
        currentYahooTicker === prevAuto?.yahooTicker
      ) {
        setValue("yahooTicker", selectedVehicle.yahooTicker ?? "", {
          shouldValidate: false,
        });
      }
      setValue("type", selectedVehicle.type, { shouldValidate: true });
      lastAutoFilledRef.current = {
        name: selectedVehicle.name,
        isinOrTicker: selectedVehicle.isinOrTicker ?? "",
        yahooTicker: selectedVehicle.yahooTicker ?? "",
      };
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: InstrumentFormValues) {
    const isIndex = values.mode === "index";
    const payload = CreateAnalysisInstrumentInputSchema.parse({
      name: values.name,
      isinOrTicker:
        values.isinOrTicker.length > 0 ? values.isinOrTicker : null,
      yahooTicker: values.yahooTicker,
      type: isIndex ? "index" : values.type,
      linkedVehicleId: isIndex
        ? null
        : values.linkedVehicleId === NO_LINKED_VEHICLE
          ? null
          : values.linkedVehicleId,
      notes: values.notes.length > 0 ? values.notes : null,
    });

    await onSubmit(payload);
  }

  const noVehiclesAvailable =
    !isIndexMode &&
    !vehiclesQuery.isLoading &&
    !vehiclesQuery.isError &&
    availableVehicles.length === 0;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar instrumento" : "Nuevo instrumento"}
      description={
        isEditing
          ? "Actualiza los metadatos del instrumento de análisis histórico."
          : "Vincula un vehículo de tu Cartera o añade un índice de referencia para comparar rentabilidades anuales en EUR."
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting
              ? "Guardando..."
              : isEditing
                ? "Guardar cambios"
                : "Crear instrumento"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-5"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {!isEditing && (
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-primary">
              Origen del instrumento
            </span>
            <div
              role="group"
              aria-label="Origen del instrumento de análisis"
              className="grid grid-cols-2 gap-1 rounded-control border border-border bg-surface-subtle p-1"
            >
              <button
                type="button"
                aria-pressed={mode === "vehicle"}
                onClick={() => handleModeChange("vehicle")}
                className={cn(
                  "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  mode === "vehicle"
                    ? "bg-brand text-white shadow-card"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                Vehículo de tu Cartera
              </button>
              <button
                type="button"
                aria-pressed={mode === "index"}
                onClick={() => handleModeChange("index")}
                className={cn(
                  "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  mode === "index"
                    ? "bg-brand text-white shadow-card"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                Índice de referencia
              </button>
            </div>
            <p className="text-xs text-ink-muted">
              Análisis se reserva a vehículos en Cartera e índices. Para
              candidatos externos, utiliza la Watchlist.
            </p>
          </div>
        )}

        {!isIndexMode && (
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-instrument-vehicle"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Vehículo de tu Cartera *
            </label>
            <Controller
              name="linkedVehicleId"
              control={control}
              render={({ field }) => (
                <Select
                  value={
                    field.value === NO_LINKED_VEHICLE ? "" : field.value
                  }
                  onValueChange={handleSelectVehicle}
                  disabled={availableVehicles.length === 0}
                >
                  <SelectTrigger
                    id="analysis-instrument-vehicle"
                    aria-invalid={
                      errors.linkedVehicleId !== undefined ? "true" : undefined
                    }
                    className="min-w-0 [&>span]:truncate"
                  >
                    <SelectValue placeholder="Selecciona un vehículo sin análisis" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableVehicles.map((vehicle) => (
                      <SelectItem key={vehicle.id} value={vehicle.id}>
                        {vehicle.name} · {vehicle.institution}
                        {vehicle.archivedAt !== null ? " (Archivado)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.linkedVehicleId?.message !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.linkedVehicleId.message}
              </p>
            )}
            {noVehiclesAvailable && (
              <InlineBanner
                variant="info"
                message="Ahora mismo no hay vehículos disponibles sin análisis en tu Cartera. Puedes crear un Índice de referencia o añadir nuevos vehículos en Cartera."
              />
            )}
            <p className="text-xs text-ink-muted">
              Solo informativo: nunca modifica saldos ni valoraciones de tu
              cartera personal.
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="analysis-instrument-name"
            className="block text-[13px] font-medium text-ink-primary"
          >
            {isIndexMode ? "Nombre del índice *" : "Nombre del instrumento *"}
          </label>
          <Input
            id="analysis-instrument-name"
            placeholder={
              isIndexMode
                ? "Ej. S&P 500 Net EUR"
                : "Ej. Fidelity MSCI World Index"
            }
            maxLength={120}
            aria-invalid={errors.name !== undefined ? "true" : undefined}
            aria-describedby={
              errors.name !== undefined
                ? "analysis-instrument-name-error"
                : undefined
            }
            {...register("name")}
          />
          {errors.name?.message !== undefined && (
            <p
              id="analysis-instrument-name-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-instrument-isin"
              className="block text-[13px] font-medium text-ink-primary"
            >
              {isIndexMode ? "ISIN o código (opcional)" : "ISIN (opcional)"}
            </label>
            <Input
              id="analysis-instrument-isin"
              placeholder={isIndexMode ? "Ej. SPX · NDDUWI" : "Ej. IE00BYX5NX33"}
              maxLength={40}
              className="font-mono"
              aria-invalid={
                errors.isinOrTicker !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.isinOrTicker !== undefined
                  ? "analysis-instrument-isin-error"
                  : undefined
              }
              {...register("isinOrTicker")}
            />
            {errors.isinOrTicker?.message !== undefined && (
              <p
                id="analysis-instrument-isin-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.isinOrTicker.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="analysis-instrument-yahoo-ticker"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Ticker Yahoo Finance (opcional)
            </label>
            <Input
              id="analysis-instrument-yahoo-ticker"
              placeholder={isIndexMode ? "Ej. ^GSPC" : "Ej. VWCE.DE"}
              maxLength={24}
              className="font-mono uppercase"
              aria-invalid={
                errors.yahooTicker !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.yahooTicker !== undefined
                  ? "analysis-instrument-yahoo-ticker-error"
                  : undefined
              }
              {...register("yahooTicker")}
            />
            {errors.yahooTicker?.message !== undefined && (
              <p
                id="analysis-instrument-yahoo-ticker-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.yahooTicker.message}
              </p>
            )}
          </div>
        </div>

        {!isIndexMode && (
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-instrument-type"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Tipo de instrumento
            </label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="analysis-instrument-type"
                    aria-invalid={
                      errors.type !== undefined ? "true" : undefined
                    }
                  >
                    <SelectValue placeholder="Selecciona un tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {VEHICLE_INSTRUMENT_TYPE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.type?.message !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.type.message}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="analysis-instrument-notes"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Notas (opcional)
          </label>
          <Textarea
            id="analysis-instrument-notes"
            placeholder="Ej. Clase acumulación EUR, referencia de renta variable global..."
            maxLength={500}
            aria-invalid={errors.notes !== undefined ? "true" : undefined}
            aria-describedby={
              errors.notes !== undefined
                ? "analysis-instrument-notes-error"
                : undefined
            }
            {...register("notes")}
          />
          {errors.notes?.message !== undefined && (
            <p
              id="analysis-instrument-notes-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.notes.message}
            </p>
          )}
        </div>
      </form>
    </DrawerShell>
  );
}
