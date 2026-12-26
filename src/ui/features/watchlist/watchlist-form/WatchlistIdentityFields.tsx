import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from "react-hook-form";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { INSTRUMENT_TYPE_OPTIONS } from "@/ui/components/domain/historical/historical-utils";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  NO_SELECTION,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

function WatchlistIdentifiersGrid({
  register,
  control,
  errors,
  onSelectYahooTicker,
}: {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly control: Control<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly onSelectYahooTicker: (symbol: string) => void;
}) {
  const [watchedName, watchedIsin] = useWatch({
    control,
    name: ["name", "isin"],
  });

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-isin"
          className="block text-[13px] font-medium text-ink-primary"
        >
          ISIN
        </label>
        <Input
          id="watchlist-isin"
          placeholder="IE00BYX5NX33"
          maxLength={20}
          className="font-mono uppercase"
          aria-invalid={errors.isin !== undefined ? "true" : undefined}
          {...register("isin")}
        />
        {errors.isin?.message !== undefined && (
          <p role="alert" className="text-xs text-negative">
            {errors.isin.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-yahoo-ticker"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Ticker Yahoo Finance
        </label>
        <YahooTickerSearchPopover
          isin={watchedIsin}
          name={watchedName}
          onSelectTicker={onSelectYahooTicker}
        >
          <Input
            id="watchlist-yahoo-ticker"
            placeholder="Ej. VWCE.DE o 0P00000RQC.F"
            maxLength={24}
            className="font-mono uppercase"
            aria-invalid={
              errors.yahooTicker !== undefined ? "true" : undefined
            }
            aria-describedby={
              errors.yahooTicker !== undefined
                ? "watchlist-yahoo-ticker-error"
                : undefined
            }
            {...register("yahooTicker")}
          />
        </YahooTickerSearchPopover>
        {errors.yahooTicker?.message !== undefined && (
          <p
            id="watchlist-yahoo-ticker-error"
            role="alert"
            className="text-xs text-negative"
          >
            {errors.yahooTicker.message}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-ticker"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Ticker
          </label>
          <Input
            id="watchlist-ticker"
            placeholder="Ej. VUAA"
            maxLength={24}
            className="font-mono uppercase"
            aria-invalid={errors.ticker !== undefined ? "true" : undefined}
            {...register("ticker")}
          />
          {errors.ticker?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.ticker.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-morningstar-id"
            className="block text-[13px] font-medium text-ink-primary"
          >
            ID de Morningstar
          </label>
          <Input
            id="watchlist-morningstar-id"
            placeholder="F00000X06T"
            maxLength={32}
            className="font-mono uppercase"
            aria-invalid={
              errors.morningstarId !== undefined ? "true" : undefined
            }
            {...register("morningstarId")}
          />
          {errors.morningstarId?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.morningstarId.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export interface WatchlistIdentityFieldsProps {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly control: Control<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly isSystemBenchmark: boolean;
  readonly isIndexType: boolean;
  readonly vehicles: readonly VehicleDto[];
  readonly onSelectYahooTicker: (symbol: string) => void;
}

export function WatchlistIdentityFields({
  register,
  control,
  errors,
  isSystemBenchmark,
  isIndexType,
  vehicles,
  onSelectYahooTicker,
}: WatchlistIdentityFieldsProps) {
  return (
    <section className="space-y-4">
      <h3 className="text-[13px] font-semibold text-ink-primary">
        Identificación
      </h3>

      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-name"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Nombre del instrumento *
        </label>
        <Input
          id="watchlist-name"
          placeholder="Ej. Fidelity MSCI World Index Fund"
          maxLength={120}
          aria-invalid={errors.name !== undefined ? "true" : undefined}
          aria-describedby={
            errors.name !== undefined ? "watchlist-name-error" : undefined
          }
          {...register("name")}
        />
        {errors.name?.message !== undefined && (
          <p
            id="watchlist-name-error"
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
            htmlFor="watchlist-type"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Tipo de instrumento *
          </label>
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={isSystemBenchmark}
              >
                <SelectTrigger
                  id="watchlist-type"
                  aria-invalid={errors.type !== undefined ? "true" : undefined}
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
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-asset-manager"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Gestora / Emisor
          </label>
          <Input
            id="watchlist-asset-manager"
            placeholder="Ej. Fidelity International"
            maxLength={100}
            aria-invalid={
              errors.assetManager !== undefined ? "true" : undefined
            }
            {...register("assetManager")}
          />
          {errors.assetManager?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.assetManager.message}
            </p>
          )}
        </div>
      </div>

      <WatchlistIdentifiersGrid
        register={register}
        control={control}
        errors={errors}
        onSelectYahooTicker={onSelectYahooTicker}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-ter"
            className="block text-[13px] font-medium text-ink-primary"
          >
            TER anual (%)
          </label>
          <div className="relative">
            <Input
              id="watchlist-ter"
              type="text"
              inputMode="decimal"
              placeholder="Ej. 0,12"
              aria-invalid={errors.terInput !== undefined ? "true" : undefined}
              aria-describedby={
                errors.terInput !== undefined
                  ? "watchlist-ter-error"
                  : undefined
              }
              className="pr-8 text-right tabular-nums"
              {...register("terInput")}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
            >
              %
            </span>
          </div>
          {errors.terInput?.message !== undefined && (
            <p
              id="watchlist-ter-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.terInput.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-linked-vehicle"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Vínculo informativo con Cartera
          </label>
          <Controller
            name="linkedVehicleId"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={isIndexType}
              >
                <SelectTrigger
                  id="watchlist-linked-vehicle"
                  className="min-w-0 [&>span]:truncate"
                >
                  <SelectValue placeholder="Sin vincular (solo seguimiento)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SELECTION}>
                    Sin vincular (solo seguimiento)
                  </SelectItem>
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
        </div>
      </div>
    </section>
  );
}
