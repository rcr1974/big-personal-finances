import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { InstrumentTypeSchema } from "@/shared/contracts/enums.contract";
import {
  type AnalysisInstrumentDto,
  type CreateAnalysisInstrumentInput,
  CreateAnalysisInstrumentInputSchema,
} from "@/shared/contracts/instruments.contract";
import { useVehicles } from "@/ui/api/vehicles.api";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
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
import { INSTRUMENT_TYPE_OPTIONS } from "@/ui/features/analysis/utils";

const NO_LINKED_VEHICLE = "__none__";
const FORM_ID = "analysis-instrument-form";

const InstrumentFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  isinOrTicker: z.string().trim().max(40, "Máximo 40 caracteres"),
  type: InstrumentTypeSchema,
  linkedVehicleId: z.string(),
  notes: z.string().trim().max(500, "Máximo 500 caracteres"),
});

type InstrumentFormValues = z.infer<typeof InstrumentFormSchema>;

function getDefaultValues(
  instrument: AnalysisInstrumentDto | null | undefined,
): InstrumentFormValues {
  if (instrument !== null && instrument !== undefined) {
    return {
      name: instrument.name,
      isinOrTicker: instrument.isinOrTicker ?? "",
      type: instrument.type,
      linkedVehicleId: instrument.linkedVehicleId ?? NO_LINKED_VEHICLE,
      notes: instrument.notes ?? "",
    };
  }

  return {
    name: "",
    isinOrTicker: "",
    type: "fund",
    linkedVehicleId: NO_LINKED_VEHICLE,
    notes: "",
  };
}

export interface InstrumentFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument?: AnalysisInstrumentDto | null;
  onSubmit: (values: CreateAnalysisInstrumentInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function InstrumentFormDrawer({
  open,
  onOpenChange,
  instrument = null,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: InstrumentFormDrawerProps) {
  const isEditing = instrument !== null;

  const vehiclesQuery = useVehicles(
    { includeArchived: true },
    { enabled: open },
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InstrumentFormValues>({
    resolver: zodResolver(InstrumentFormSchema),
    defaultValues: getDefaultValues(instrument),
  });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(instrument));
    }
  }, [open, instrument, reset]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: InstrumentFormValues) {
    const payload = CreateAnalysisInstrumentInputSchema.parse({
      name: values.name,
      isinOrTicker: values.isinOrTicker.length > 0 ? values.isinOrTicker : null,
      type: values.type,
      linkedVehicleId:
        values.linkedVehicleId === NO_LINKED_VEHICLE
          ? null
          : values.linkedVehicleId,
      notes: values.notes.length > 0 ? values.notes : null,
    });

    await onSubmit(payload);
  }

  const vehicles = vehiclesQuery.data?.vehicles ?? [];

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar instrumento" : "Nuevo instrumento"}
      description={
        isEditing
          ? "Actualiza los metadatos del instrumento de análisis histórico."
          : "Añade un fondo, ETF, acción, plan o índice para comparar su rentabilidad anual en EUR."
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

        <div className="space-y-1.5">
          <label
            htmlFor="analysis-instrument-name"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Nombre del instrumento
          </label>
          <Input
            id="analysis-instrument-name"
            placeholder="Ej. Fidelity MSCI World Index"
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
              ISIN o Ticker (opcional)
            </label>
            <Input
              id="analysis-instrument-isin"
              placeholder="Ej. IE00BYX5NX33"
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
                    {INSTRUMENT_TYPE_OPTIONS.map((option) => (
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
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="analysis-instrument-vehicle"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Vehículo de cartera vinculado (opcional)
          </label>
          <Controller
            name="linkedVehicleId"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="analysis-instrument-vehicle">
                  <SelectValue placeholder="Sin vínculo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LINKED_VEHICLE}>Sin vínculo</SelectItem>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.name} · {vehicle.institution}
                      {vehicle.archivedAt !== null ? " (Archivado)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <p className="text-xs text-ink-muted">
            Solo informativo: nunca modifica saldos ni valoraciones de tu
            cartera personal.
          </p>
        </div>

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
