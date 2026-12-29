import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from "react-hook-form";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  type CatalogSelectOption,
  getSelectableCatalogOptions,
} from "@/shared/formatters";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Textarea } from "@/ui/components/ui/textarea";
import {
  type InstrumentFormMode,
  type InstrumentFormValues,
  NO_LINKED_VEHICLE,
} from "@/ui/features/analysis/instrument-form/instrument-form.schema";
import { cn } from "@/ui/lib/utils";

export function InstrumentOriginSelector({
  mode,
  onModeChange,
}: {
  mode: InstrumentFormMode;
  onModeChange: (nextMode: InstrumentFormMode) => void;
}) {
  return (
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
          onClick={() => onModeChange("vehicle")}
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
          onClick={() => onModeChange("index")}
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
        Análisis se reserva a vehículos en Cartera e índices. Para candidatos
        externos, utiliza la Watchlist.
      </p>
    </div>
  );
}

export function InstrumentLinkedVehicleField({
  control,
  availableVehicles,
  noVehiclesAvailable,
  error,
  onSelectVehicle,
}: {
  control: Control<InstrumentFormValues>;
  availableVehicles: readonly VehicleDto[];
  noVehiclesAvailable: boolean;
  error: string | undefined;
  onSelectVehicle: (vehicleId: string) => void;
}) {
  return (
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
            value={field.value === NO_LINKED_VEHICLE ? "" : field.value}
            onValueChange={onSelectVehicle}
            disabled={availableVehicles.length === 0}
          >
            <SelectTrigger
              id="analysis-instrument-vehicle"
              aria-invalid={error !== undefined ? "true" : undefined}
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
      {error !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {error}
        </p>
      )}
      {noVehiclesAvailable && (
        <InlineBanner
          variant="info"
          message="Ahora mismo no hay vehículos disponibles sin análisis en tu Cartera. Puedes crear un Índice de referencia o añadir nuevos vehículos en Cartera."
        />
      )}
      <p className="text-xs text-ink-muted">
        Solo informativo: nunca modifica saldos ni valoraciones de tu cartera
        personal.
      </p>
    </div>
  );
}

function InstrumentIdentifierFields({
  isIndexMode,
  register,
  control,
  errors,
  onSelectYahooTicker,
}: {
  isIndexMode: boolean;
  register: UseFormRegister<InstrumentFormValues>;
  control: Control<InstrumentFormValues>;
  errors: FieldErrors<InstrumentFormValues>;
  onSelectYahooTicker: (symbol: string) => void;
}) {
  const [watchedName, watchedIsin] = useWatch({
    control,
    name: ["name", "isinOrTicker"],
  });

  return (
    <div className="space-y-4">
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
          aria-invalid={errors.isinOrTicker !== undefined ? "true" : undefined}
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
        <YahooTickerSearchPopover
          isin={watchedIsin}
          name={watchedName}
          onSelectTicker={onSelectYahooTicker}
        >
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
        </YahooTickerSearchPopover>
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
  );
}

export function InstrumentMetadataFields({
  isIndexMode,
  register,
  control,
  errors,
  vehicleTypeOptions,
  onSelectYahooTicker,
}: {
  isIndexMode: boolean;
  register: UseFormRegister<InstrumentFormValues>;
  control: Control<InstrumentFormValues>;
  errors: FieldErrors<InstrumentFormValues>;
  vehicleTypeOptions?: readonly CatalogSelectOption[];
  onSelectYahooTicker: (symbol: string) => void;
}) {
  const options =
    vehicleTypeOptions ?? getSelectableCatalogOptions("vehicle_type", undefined);

  return (
    <>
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

      <InstrumentIdentifierFields
        isIndexMode={isIndexMode}
        register={register}
        control={control}
        errors={errors}
        onSelectYahooTicker={onSelectYahooTicker}
      />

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
    </>
  );
}
