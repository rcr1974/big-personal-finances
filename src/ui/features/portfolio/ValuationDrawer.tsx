import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import {
  type Control,
  Controller,
  type FieldErrors,
  useForm,
  type UseFormRegister,
} from "react-hook-form";
import type {
  UpsertValuationInput,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { InformativePositionSection } from "@/ui/features/portfolio/InformativePositionSection";
import { computeInformativeTotalCents } from "@/ui/features/portfolio/utils";
import {
  buildUpsertValuationInput,
  createValuationFormSchema,
  getValuationFormDefaults,
  type ValuationFormValues,
} from "@/ui/features/portfolio/vehicle-form.helpers";

const FORM_ID = "valuation-drawer-form";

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

function getDrawerDescription(vehicle: VehicleDto | null): string {
  if (vehicle === null) {
    return "";
  }
  return vehicle.isinOrTicker !== null
    ? `${vehicle.name} · ${vehicle.isinOrTicker}`
    : vehicle.name;
}

interface ValuationMainFieldsProps {
  register: UseFormRegister<ValuationFormValues>;
  control: Control<ValuationFormValues>;
  errors: FieldErrors<ValuationFormValues>;
  isEditing: boolean;
  startMonth: string;
  netContributedCents: number | undefined;
  referenceCurrentValue: number | undefined;
}

function ValuationMainFields({
  register,
  control,
  errors,
  isEditing,
  startMonth,
  netContributedCents,
  referenceCurrentValue,
}: ValuationMainFieldsProps) {
  return (
    <>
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

      <div className="space-y-2 rounded-card border border-border bg-surface p-4">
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
              valueCents={typeof field.value === "number" ? field.value : null}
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
              <span>Anterior: {formatCentsToEur(referenceCurrentValue)}</span>
            )}
          </p>
        )}
      </div>
    </>
  );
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
    defaultValues: getValuationFormDefaults({
      vehicle,
      initialValuation,
      currentValueCents,
      defaultYearMonth,
    }),
  });

  useEffect(() => {
    if (open) {
      reset(
        getValuationFormDefaults({
          vehicle,
          initialValuation,
          currentValueCents,
          defaultYearMonth,
        }),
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

  const computedInformativeCents = computeInformativeTotalCents(
    watch("infoUnitsInput"),
    watch("infoUnitPriceCents"),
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

    await onSubmit({
      vehicleId: vehicle.id,
      yearMonth: values.yearMonth,
      input: buildUpsertValuationInput(values),
    });
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar valoración" : "Actualizar valoración"}
      description={getDrawerDescription(vehicle)}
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

        <ValuationMainFields
          register={register}
          control={control}
          errors={errors}
          isEditing={isEditing}
          startMonth={startMonth}
          netContributedCents={netContributedCents}
          referenceCurrentValue={currentValueCents ?? vehicle?.currentValueCents}
        />

        <Controller
          name="infoUnitPriceCents"
          control={control}
          render={({ field }) => (
            <InformativePositionSection
              idPrefix="valuation"
              title="Datos de unidades (opcional / informativo)"
              unitsLabel="Unidades"
              priceLabel="Precio unitario (€)"
              applyButtonLabel="Usar Uds × Precio como total"
              isOpen={infoSectionOpen}
              onToggle={() => setInfoSectionOpen((prev) => !prev)}
              unitsRegisterProps={register("infoUnitsInput")}
              unitsError={errors.infoUnitsInput?.message}
              unitPriceValue={field.value}
              onUnitPriceChange={(cents) => field.onChange(cents)}
              onUnitPriceBlur={field.onBlur}
              unitPriceError={errors.infoUnitPriceCents?.message}
              canApply={computedInformativeCents !== null}
              isSubmitting={isSubmitting}
              onApply={handleApplyInformativeTotal}
            />
          )}
        />
      </form>
    </DrawerShell>
  );
}
