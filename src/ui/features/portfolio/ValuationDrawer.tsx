import { zodResolver } from "@hookform/resolvers/zod";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import {
  type UpsertValuationInput,
  UpsertValuationInputSchema,
  type ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import {
  InfoUnitsSchema,
  NonNegativeCentsSchema,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  computeInformativeTotalCents,
  getCurrentYearMonth,
  normalizeInfoUnitsInput,
} from "@/ui/features/portfolio/utils";

function createValuationFormSchema(startMonth: string) {
  return z.object({
    yearMonth: YearMonthSchema.refine((value) => value >= startMonth, {
      message: `El mes no puede ser anterior al inicio del vehículo (${startMonth})`,
    }),
    totalValueCents: z
      .number({
        required_error: "Introduce un importe válido",
        invalid_type_error: "Introduce un importe válido",
      })
      .int("El importe debe ser un entero en céntimos")
      .min(0, "El importe no puede ser negativo"),
    infoUnitsInput: z.string().superRefine((raw, ctx) => {
      const normalized = normalizeInfoUnitsInput(raw);
      if (normalized === null) {
        return;
      }
      const parsed = InfoUnitsSchema.safeParse(normalized);
      if (!parsed.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            parsed.error.issues[0]?.message ??
            "Formato decimal inválido (ej. 12.3456)",
        });
      }
    }),
    infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  });
}

type ValuationFormValues = z.infer<ReturnType<typeof createValuationFormSchema>>;

const FORM_ID = "valuation-drawer-form";

function getDefaultValues(
  vehicle: VehicleDto | null,
  initialValuation: ValuationDto | null,
  currentValueCents: number | undefined,
  defaultYearMonth: string | undefined,
): ValuationFormValues {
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

export interface ValuationDrawerSubmitPayload {
  vehicleId: string;
  yearMonth: string;
  input: UpsertValuationInput;
}

export interface ValuationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle: VehicleDto | null;
  initialValuation?: ValuationDto | null;
  netContributedCents?: number;
  currentValueCents?: number;
  defaultYearMonth?: string;
  onSubmit: (payload: ValuationDrawerSubmitPayload) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function ValuationDrawer({
  open,
  onOpenChange,
  vehicle,
  initialValuation = null,
  netContributedCents,
  currentValueCents,
  defaultYearMonth,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: ValuationDrawerProps) {
  const isEditing = initialValuation !== null;
  const [infoSectionOpen, setInfoSectionOpen] = useState(true);

  const startMonth = vehicle?.startMonth ?? "1900-01";
  const formSchema = useMemo(
    () => createValuationFormSchema(startMonth),
    [startMonth],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ValuationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: getDefaultValues(
      vehicle,
      initialValuation,
      currentValueCents,
      defaultYearMonth,
    ),
  });

  useEffect(() => {
    if (open) {
      reset(
        getDefaultValues(
          vehicle,
          initialValuation,
          currentValueCents,
          defaultYearMonth,
        ),
      );
      setInfoSectionOpen(true);
    }
  }, [
    open,
    vehicle,
    initialValuation,
    currentValueCents,
    defaultYearMonth,
    reset,
  ]);

  const watchedUnitsInput = watch("infoUnitsInput");
  const watchedUnitPriceCents = watch("infoUnitPriceCents");
  const computedInformativeCents = computeInformativeTotalCents(
    watchedUnitsInput,
    watchedUnitPriceCents,
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleApplyInformativeTotal() {
    if (computedInformativeCents === null) {
      return;
    }
    setValue("totalValueCents", computedInformativeCents, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  async function handleFormSubmit(values: ValuationFormValues) {
    if (vehicle === null) {
      return;
    }

    const input = UpsertValuationInputSchema.parse({
      totalValueCents: values.totalValueCents,
      infoUnits: normalizeInfoUnitsInput(values.infoUnitsInput),
      infoUnitPriceCents: values.infoUnitPriceCents,
    });

    await onSubmit({
      vehicleId: vehicle.id,
      yearMonth: values.yearMonth,
      input,
    });
  }

  const description =
    vehicle !== null
      ? vehicle.isinOrTicker !== null
        ? `${vehicle.name} · ${vehicle.isinOrTicker}`
        : vehicle.name
      : "";

  const referenceCurrentValue = currentValueCents ?? vehicle?.currentValueCents;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar valoración" : "Actualizar valoración"}
      description={description}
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
          <Button
            type="submit"
            form={FORM_ID}
            disabled={isSubmitting || vehicle === null}
          >
            {isSubmitting ? "Guardando..." : "Guardar valoración"}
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
            htmlFor="valuation-year-month"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Mes de valoración
          </label>
          <Input
            id="valuation-year-month"
            type="text"
            inputMode="numeric"
            placeholder="2026-11"
            maxLength={7}
            disabled={isEditing}
            className="tabular-nums"
            aria-invalid={errors.yearMonth !== undefined ? "true" : undefined}
            aria-describedby={
              errors.yearMonth !== undefined
                ? "valuation-year-month-error"
                : undefined
            }
            {...register("yearMonth")}
          />
          {errors.yearMonth?.message !== undefined ? (
            <p
              id="valuation-year-month-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.yearMonth.message}
            </p>
          ) : (
            <p className="text-xs text-ink-muted">
              {isEditing
                ? "Estás editando una valoración ya registrada."
                : `Formato AAAA-MM (desde ${startMonth}).`}
            </p>
          )}
        </div>

        <div className="rounded-card border border-border bg-surface p-4 space-y-2">
          <label
            htmlFor="valuation-total-value"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Valor total actual (€)
          </label>
          <Controller
            name="totalValueCents"
            control={control}
            render={({ field }) => (
              <MoneyInput
                id="valuation-total-value"
                valueCents={
                  typeof field.value === "number" ? field.value : null
                }
                onChangeCents={(cents) => field.onChange(cents)}
                onBlur={field.onBlur}
                allowNegative={false}
                placeholder="0,00"
                {...(errors.totalValueCents?.message !== undefined
                  ? { error: errors.totalValueCents.message }
                  : {})}
              />
            )}
          />
          {(netContributedCents !== undefined ||
            referenceCurrentValue !== undefined) && (
            <p className="text-xs tabular-nums text-ink-muted">
              {netContributedCents !== undefined && (
                <span>
                  Aportado neto: {formatCentsToEur(netContributedCents)}
                </span>
              )}
              {netContributedCents !== undefined &&
                referenceCurrentValue !== undefined && <span> · </span>}
              {referenceCurrentValue !== undefined && (
                <span>
                  Anterior: {formatCentsToEur(referenceCurrentValue)}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="rounded-card border border-border bg-surface-subtle/30 p-4">
          <button
            type="button"
            aria-expanded={infoSectionOpen}
            onClick={() => setInfoSectionOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
          >
            <span className="text-[13px] font-semibold text-ink-primary">
              Datos de unidades (opcional / informativo)
            </span>
            {infoSectionOpen ? (
              <ChevronUp className="h-4 w-4 text-ink-muted" />
            ) : (
              <ChevronDown className="h-4 w-4 text-ink-muted" />
            )}
          </button>

          {infoSectionOpen && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="valuation-info-units"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Unidades
                  </label>
                  <Input
                    id="valuation-info-units"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ej. 312,50"
                    className="tabular-nums"
                    aria-invalid={
                      errors.infoUnitsInput !== undefined ? "true" : undefined
                    }
                    aria-describedby={
                      errors.infoUnitsInput !== undefined
                        ? "valuation-info-units-error"
                        : undefined
                    }
                    {...register("infoUnitsInput")}
                  />
                  {errors.infoUnitsInput?.message !== undefined && (
                    <p
                      id="valuation-info-units-error"
                      role="alert"
                      className="text-xs text-negative"
                    >
                      {errors.infoUnitsInput.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="valuation-info-unit-price"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Precio unitario (€)
                  </label>
                  <Controller
                    name="infoUnitPriceCents"
                    control={control}
                    render={({ field }) => (
                      <MoneyInput
                        id="valuation-info-unit-price"
                        valueCents={field.value}
                        onChangeCents={(cents) => field.onChange(cents)}
                        onBlur={field.onBlur}
                        allowNegative={false}
                        placeholder="0,00"
                        {...(errors.infoUnitPriceCents?.message !== undefined
                          ? { error: errors.infoUnitPriceCents.message }
                          : {})}
                      />
                    )}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 py-0.5 text-xs font-medium"
                  disabled={computedInformativeCents === null || isSubmitting}
                  onClick={handleApplyInformativeTotal}
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Usar Uds × Precio como total
                </Button>
                <span className="text-[11px] text-ink-muted">
                  Solo informativo; nunca recalcula el valor automáticamente.
                </span>
              </div>
            </div>
          )}
        </div>
      </form>
    </DrawerShell>
  );
}
