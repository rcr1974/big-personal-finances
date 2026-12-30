import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from "react-hook-form";
import {
  type CatalogSelectOption,
  getSelectableCatalogOptions,
} from "@/shared/formatters";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import type { VehicleFormValues } from "@/ui/features/portfolio/vehicle-form.helpers";

export interface VehicleIdentityFieldsProps {
  register: UseFormRegister<VehicleFormValues>;
  control: Control<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  vehicleTypeOptions?: readonly CatalogSelectOption[];
  onSelectYahooTicker: (symbol: string) => void;
}

function VehicleIdentifiersFields({
  register,
  control,
  errors,
  onSelectYahooTicker,
}: VehicleIdentityFieldsProps) {
  const [watchedName, watchedIsin] = useWatch({
    control,
    name: ["name", "isinOrTicker"],
  });

  return (
    <>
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
          aria-invalid={errors.isinOrTicker !== undefined ? "true" : undefined}
          aria-describedby={
            errors.isinOrTicker !== undefined ? "vehicle-isin-error" : undefined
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
        <YahooTickerSearchPopover
          isin={watchedIsin}
          name={watchedName}
          onSelectTicker={onSelectYahooTicker}
        >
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
        </YahooTickerSearchPopover>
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
    </>
  );
}

function VehicleInitialSetupFields({
  register,
  control,
  errors,
  vehicleTypeOptions,
}: VehicleIdentityFieldsProps) {
  const options =
    vehicleTypeOptions ?? getSelectableCatalogOptions("vehicle_type", undefined);

  return (
    <>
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
                  aria-invalid={errors.type !== undefined ? "true" : undefined}
                >
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((option) => (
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
            aria-invalid={errors.institution !== undefined ? "true" : undefined}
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
            aria-invalid={errors.startMonth !== undefined ? "true" : undefined}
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
    </>
  );
}

export function VehicleIdentityFields(props: VehicleIdentityFieldsProps) {
  return (
    <>
      <VehicleIdentifiersFields {...props} />
      <VehicleInitialSetupFields {...props} />
    </>
  );
}
