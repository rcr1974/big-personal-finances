import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import type { AppSettingsDto } from "@/shared/contracts/settings.contract";
import { useUpdateSettings } from "@/ui/api/settings.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Switch } from "@/ui/components/ui/switch";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

const PreferencesFormSchema = z.object({
  anomalyAlertsEnabled: z.boolean(),
  anomalyThresholdPct: z
    .number({
      required_error: "Introduce un porcentaje entero entre 5 y 100",
      invalid_type_error: "Introduce un porcentaje entero entre 5 y 100",
    })
    .int("Debe ser un porcentaje entero")
    .min(5, "Mínimo 5%")
    .max(100, "Máximo 100%"),
});

type PreferencesFormValues = z.infer<typeof PreferencesFormSchema>;

export interface PreferencesCardProps {
  settings: AppSettingsDto;
}

export function PreferencesCard({ settings }: PreferencesCardProps) {
  const alertsSwitchId = useId();
  const thresholdInputId = useId();
  const currencyInputId = useId();
  const formatInputId = useId();

  const [submitError, setSubmitError] = useState<string | null>(null);
  const updateMutation = useUpdateSettings();

  const {
    clearErrors,
    control,
    getValues,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<PreferencesFormValues>({
    resolver: zodResolver(PreferencesFormSchema),
    defaultValues: {
      anomalyAlertsEnabled: settings.anomalyAlertsEnabled,
      anomalyThresholdPct: settings.anomalyThresholdPct,
    },
  });

  useEffect(() => {
    reset({
      anomalyAlertsEnabled: settings.anomalyAlertsEnabled,
      anomalyThresholdPct: settings.anomalyThresholdPct,
    });
  }, [
    reset,
    settings.anomalyAlertsEnabled,
    settings.anomalyThresholdPct,
  ]);

  const alertsEnabled = watch("anomalyAlertsEnabled");
  const watchedThreshold = watch("anomalyThresholdPct");
  const thresholdLabelNumber = Number.isFinite(watchedThreshold)
    ? watchedThreshold
    : settings.anomalyThresholdPct;

  async function onSubmit(values: PreferencesFormValues) {
    setSubmitError(null);
    try {
      const updated = await updateMutation.mutateAsync({
        anomalyThresholdPct: values.anomalyThresholdPct,
        anomalyAlertsEnabled: values.anomalyAlertsEnabled,
      });
      reset({
        anomalyAlertsEnabled: updated.anomalyAlertsEnabled,
        anomalyThresholdPct: updated.anomalyThresholdPct,
      });
      toast.success("Preferencias guardadas");
    } catch (error) {
      const message = getSettingsErrorMessage(
        error,
        "No se pudieron guardar las preferencias.",
      );
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Preferencias y Detector de Erratas
        </h2>
        <p className="text-[13px] text-ink-secondary">
          Configuración regional y reglas de revisión automática durante el
          Cierre Mensual.
        </p>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
        className="mt-5 space-y-5"
      >
        {submitError !== null && (
          <InlineBanner variant="error" message={submitError} />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor={currencyInputId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Moneda base
            </label>
            <Input
              id={currencyInputId}
              value={`${settings.currency} (€) — Euro`}
              readOnly
              className="cursor-default bg-surface-subtle text-ink-secondary"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={formatInputId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Formato numérico
            </label>
            <Input
              id={formatInputId}
              value="1.234,56 € (Europeo / Español)"
              readOnly
              className="cursor-default bg-surface-subtle text-ink-secondary"
            />
          </div>
        </div>

        <div className="space-y-4 border-t border-border pt-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <label
                htmlFor={alertsSwitchId}
                className="block text-sm font-medium text-ink-primary"
              >
                Activar alertas de variación brusca en Cierre Mensual
              </label>
              <p className="text-[13px] text-ink-secondary">
                Muestra un aviso en ámbar si una valoración varía más de un{" "}
                <span className="font-medium tabular-nums">
                  ±{thresholdLabelNumber}%
                </span>{" "}
                respecto al mes anterior.
              </p>
            </div>
            <Controller
              control={control}
              name="anomalyAlertsEnabled"
              render={({ field }) => (
                <Switch
                  id={alertsSwitchId}
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked);
                    if (!checked) {
                      const currentThreshold = getValues("anomalyThresholdPct");
                      const isThresholdValid =
                        Number.isSafeInteger(currentThreshold) &&
                        currentThreshold >= 5 &&
                        currentThreshold <= 100;
                      if (!isThresholdValid) {
                        setValue(
                          "anomalyThresholdPct",
                          settings.anomalyThresholdPct,
                          { shouldDirty: false, shouldValidate: false },
                        );
                        clearErrors("anomalyThresholdPct");
                      }
                    }
                  }}
                  disabled={updateMutation.isPending}
                  aria-label="Activar alertas de variación brusca en Cierre Mensual"
                />
              )}
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor={thresholdInputId}
                className="block text-[13px] font-medium text-ink-primary"
              >
                Umbral de variación (%)
              </label>
              <div className="flex items-center gap-2">
                <Controller
                  control={control}
                  name="anomalyThresholdPct"
                  render={({ field }) => (
                    <Input
                      id={thresholdInputId}
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={
                        Number.isNaN(field.value) ? "" : String(field.value)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        field.onChange(raw === "" ? Number.NaN : Number(raw));
                      }}
                      onBlur={field.onBlur}
                      disabled={!alertsEnabled || updateMutation.isPending}
                      aria-invalid={errors.anomalyThresholdPct !== undefined}
                      className="w-28 text-right tabular-nums"
                    />
                  )}
                />
                <span className="text-[13px] text-ink-muted">
                  % (rango permitido: 5% – 100%)
                </span>
              </div>
              {errors.anomalyThresholdPct?.message !== undefined && (
                <p role="alert" className="text-xs font-medium text-negative">
                  {errors.anomalyThresholdPct.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={!isDirty || updateMutation.isPending}
            >
              <Save className="h-4 w-4" />
              {updateMutation.isPending
                ? "Guardando..."
                : "Guardar preferencias"}
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}
