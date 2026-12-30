import { Sparkles } from "lucide-react";
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from "react-hook-form";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  buildInstrumentTypeOptions,
  type CatalogSelectOption,
} from "@/shared/formatters";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import type { WatchlistFormValues } from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";
import { WatchlistTerAndLinkRow } from "@/ui/features/watchlist/watchlist-form/WatchlistTerAndLinkRow";

export interface WatchlistIdentityFieldsProps {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly control: Control<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly isSystemBenchmark: boolean;
  readonly isIndexType: boolean;
  readonly vehicles: readonly VehicleDto[];
  readonly instrumentTypeOptions?: readonly CatalogSelectOption[];
  readonly onSelectYahooTicker: (symbol: string) => void;
  readonly onOpenYahooProfile?: () => void;
}

function WatchlistIdentifiersGrid({
  register,
  control,
  errors,
  onSelectYahooTicker,
  onOpenYahooProfile,
}: WatchlistIdentityFieldsProps) {
  const [watchedName, watchedIsin, watchedYahooTicker] = useWatch({
    control,
    name: ["name", "isin", "yahooTicker"],
  });

  const canEnrichFromYahoo = YahooTickerSchema.safeParse(
    watchedYahooTicker ?? "",
  ).success;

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="watchlist-yahoo-ticker"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Ticker Yahoo Finance
          </label>
          {onOpenYahooProfile !== undefined && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!canEnrichFromYahoo}
              title={
                canEnrichFromYahoo
                  ? "Consultar y previsualizar metadatos desde Yahoo Finance"
                  : "Introduce primero un ticker de Yahoo Finance válido"
              }
              onClick={onOpenYahooProfile}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Completar ficha desde Yahoo
            </Button>
          )}
        </div>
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

export function WatchlistIdentityFields(props: WatchlistIdentityFieldsProps) {
  const {
    register,
    control,
    errors,
    isSystemBenchmark,
    isIndexType,
    vehicles,
    instrumentTypeOptions,
  } = props;
  const typeOptions =
    instrumentTypeOptions ?? buildInstrumentTypeOptions(undefined);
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
                  {typeOptions.map((option) => (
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

      <WatchlistIdentifiersGrid {...props} />

      <WatchlistTerAndLinkRow
        register={register}
        control={control}
        errors={errors}
        isIndexType={isIndexType}
        vehicles={vehicles}
      />
    </section>
  );
}
