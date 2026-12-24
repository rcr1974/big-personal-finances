import { zodResolver } from "@hookform/resolvers/zod";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { KidRiskLevelSchema } from "@/shared/contracts/buckets.contract";
import {
  OptionalYahooTickerInputSchema,
  YearMonthSchema,
} from "@/shared/contracts/common.contract";
import {
  type PatrimonialBucket,
  PatrimonialBucketSchema,
  VehicleTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  type CreateVehicleInput,
  CreateVehicleInputSchema,
  InfoUnitsSchema,
  NonNegativeCentsSchema,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { PATRIMONIAL_BUCKET_OPTIONS } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  computeInformativeTotalCents,
  getCurrentYearMonth,
  normalizeInfoUnitsInput,
  VEHICLE_TYPE_OPTIONS,
} from "@/ui/features/portfolio/utils";

const UNASSIGNED_BUCKET_VALUE = "__none__";

const VehicleFormSchema = z.object({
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
  infoUnitsInput: z.string().superRefine((raw, ctx) => {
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
  }),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
});

type VehicleFormValues = z.infer<typeof VehicleFormSchema>;

const FORM_ID = "vehicle-drawer-form";

function getDefaultValues(
  vehicle: VehicleDto | null | undefined,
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
    type: "fund",
    institution: "",
    initialValueCents: 0,
    startMonth: getCurrentYearMonth(),
    bucketKey: null,
    kidRiskLevel: null,
    infoUnitsInput: "",
    infoUnitPriceCents: null,
  };
}

export interface VehicleDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle?: VehicleDto | null;
  onSubmit: (values: CreateVehicleInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function VehicleDrawer({
  open,
  onOpenChange,
  vehicle = null,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: VehicleDrawerProps) {
  const isEditing = vehicle !== null;
  const [infoSectionOpen, setInfoSectionOpen] = useState(true);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(VehicleFormSchema),
    defaultValues: getDefaultValues(vehicle),
  });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(vehicle));
      setInfoSectionOpen(true);
    }
  }, [open, vehicle, reset]);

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
    setValue("initialValueCents", computedInformativeCents, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  async function handleFormSubmit(values: VehicleFormValues) {
    const payload = CreateVehicleInputSchema.parse({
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
    });

    await onSubmit(payload);
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar vehículo" : "Nuevo vehículo"}
      description={
        isEditing
          ? "Actualiza los datos del fondo, ETF, acción o plan de pensiones."
          : "Añade un nuevo vehículo de inversión a tu cartera consolidada."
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
                : "Crear vehículo"}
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
            htmlFor="vehicle-name"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Nombre del vehículo
          </label>
          <Input
            id="vehicle-name"
            placeholder="Ej. Fidelity MSCI World Index Fund"
            maxLength={100}
            aria-invalid={errors.name !== undefined ? "true" : undefined}
            aria-describedby={
              errors.name !== undefined ? "vehicle-name-error" : undefined
            }
            {...register("name")}
          />
          {errors.name?.message !== undefined && (
            <p
              id="vehicle-name-error"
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
              htmlFor="vehicle-isin"
              className="block text-[13px] font-medium text-ink-primary"
            >
              ISIN (opcional)
            </label>
            <Input
              id="vehicle-isin"
              placeholder="Ej. IE00BYX5NX33"
              maxLength={24}
              className="font-mono uppercase"
              aria-invalid={
                errors.isinOrTicker !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.isinOrTicker !== undefined
                  ? "vehicle-isin-error"
                  : undefined
              }
              {...register("isinOrTicker")}
            />
            {errors.isinOrTicker?.message !== undefined && (
              <p
                id="vehicle-isin-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.isinOrTicker.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-yahoo-ticker"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Ticker Yahoo Finance (opcional)
            </label>
            <Input
              id="vehicle-yahoo-ticker"
              placeholder="Ej. VWCE.DE o 0P00000RQC.F"
              maxLength={24}
              className="font-mono uppercase"
              aria-invalid={
                errors.yahooTicker !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.yahooTicker !== undefined
                  ? "vehicle-yahoo-ticker-error"
                  : undefined
              }
              {...register("yahooTicker")}
            />
            {errors.yahooTicker?.message !== undefined ? (
              <p
                id="vehicle-yahoo-ticker-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.yahooTicker.message}
              </p>
            ) : (
              <p className="text-xs text-ink-muted">
                Solo usado para consultas bajo demanda en Análisis y Watchlist.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-type"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Tipo de vehículo
            </label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="vehicle-type"
                    aria-invalid={
                      errors.type !== undefined ? "true" : undefined
                    }
                  >
                    <SelectValue placeholder="Selecciona un tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {VEHICLE_TYPE_OPTIONS.map((option) => (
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

          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-institution"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Entidad
            </label>
            <Input
              id="vehicle-institution"
              placeholder="Ej. MyInvestor, Interactive Brokers, Indexa Capital"
              maxLength={80}
              aria-invalid={
                errors.institution !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.institution !== undefined
                  ? "vehicle-institution-error"
                  : undefined
              }
              {...register("institution")}
            />
            {errors.institution?.message !== undefined && (
              <p
                id="vehicle-institution-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.institution.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-initial-value"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Valor inicial
            </label>
            <Controller
              name="initialValueCents"
              control={control}
              render={({ field }) => (
                <MoneyInput
                  id="vehicle-initial-value"
                  valueCents={
                    typeof field.value === "number" ? field.value : null
                  }
                  onChangeCents={(cents) => field.onChange(cents)}
                  onBlur={field.onBlur}
                  allowNegative={false}
                  placeholder="0,00"
                  {...(errors.initialValueCents?.message !== undefined
                    ? { error: errors.initialValueCents.message }
                    : {})}
                />
              )}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-start-month"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Mes de inicio
            </label>
            <Input
              id="vehicle-start-month"
              type="text"
              inputMode="numeric"
              placeholder="2026-01"
              maxLength={7}
              className="tabular-nums"
              aria-invalid={
                errors.startMonth !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.startMonth !== undefined
                  ? "vehicle-start-month-error"
                  : undefined
              }
              {...register("startMonth")}
            />
            {errors.startMonth?.message !== undefined ? (
              <p
                id="vehicle-start-month-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.startMonth.message}
              </p>
            ) : (
              <p className="text-xs text-ink-muted">
                Formato AAAA-MM (ej. 2026-01).
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4 rounded-card border border-border bg-surface-subtle/30 p-4">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold text-ink-primary">
              Clasificación patrimonial (opcional)
            </p>
            <p className="text-xs text-ink-muted">
              Asocia este vehículo a un cubo y a su nivel de riesgo KID para el seguimiento en Cubos.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-bucket"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Cubo patrimonial
            </label>
            <Controller
              name="bucketKey"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value ?? UNASSIGNED_BUCKET_VALUE}
                  onValueChange={(val) => {
                    field.onChange(
                      val === UNASSIGNED_BUCKET_VALUE
                        ? null
                        : (val as PatrimonialBucket),
                    );
                  }}
                >
                  <SelectTrigger id="vehicle-bucket">
                    <SelectValue placeholder="Sin asignar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED_BUCKET_VALUE}>
                      Sin asignar
                    </SelectItem>
                    {PATRIMONIAL_BUCKET_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-primary">
              Nivel de riesgo KID (0–7)
            </span>
            <Controller
              name="kidRiskLevel"
              control={control}
              render={({ field }) => (
                <KidRiskSelector
                  id="vehicle-kid-risk"
                  value={field.value}
                  onChange={field.onChange}
                  showClearButton={true}
                  disabled={isSubmitting}
                  {...(errors.kidRiskLevel?.message !== undefined
                    ? { error: errors.kidRiskLevel.message }
                    : {})}
                />
              )}
            />
            <p className="text-xs text-ink-muted">
              0 = liquidez sin riesgo de mercado; 1–7 escala PRIIPs.
            </p>
          </div>
        </div>

        <div className="rounded-card border border-border bg-surface-subtle/30 p-4">
          <button
            type="button"
            aria-expanded={infoSectionOpen}
            onClick={() => setInfoSectionOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
          >
            <span className="text-[13px] font-semibold text-ink-primary">
              Datos informativos (opcionales)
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
                    htmlFor="vehicle-info-units"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Unidades / participaciones
                  </label>
                  <Input
                    id="vehicle-info-units"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ej. 312,50"
                    className="tabular-nums"
                    aria-invalid={
                      errors.infoUnitsInput !== undefined ? "true" : undefined
                    }
                    aria-describedby={
                      errors.infoUnitsInput !== undefined
                        ? "vehicle-info-units-error"
                        : undefined
                    }
                    {...register("infoUnitsInput")}
                  />
                  {errors.infoUnitsInput?.message !== undefined && (
                    <p
                      id="vehicle-info-units-error"
                      role="alert"
                      className="text-xs text-negative"
                    >
                      {errors.infoUnitsInput.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="vehicle-info-unit-price"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Precio unitario
                  </label>
                  <Controller
                    name="infoUnitPriceCents"
                    control={control}
                    render={({ field }) => (
                      <MoneyInput
                        id="vehicle-info-unit-price"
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
                  Usar Uds × Precio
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
