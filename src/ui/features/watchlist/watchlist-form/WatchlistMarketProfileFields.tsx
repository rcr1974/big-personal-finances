import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { Input } from "@/ui/components/ui/input";
import type { WatchlistFormValues } from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

export interface WatchlistMarketProfileFieldsProps {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
}

export function WatchlistMarketProfileFields({
  register,
  errors,
}: WatchlistMarketProfileFieldsProps) {
  return (
    <section className="space-y-4 border-t border-border pt-5">
      <h3 className="text-[13px] font-semibold text-ink-primary">
        Perfil y datos de mercado
      </h3>

      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-category"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Categoría
        </label>
        <Input
          id="watchlist-category"
          placeholder="Ej. RV Global Cap. Grande Blend"
          maxLength={100}
          aria-invalid={errors.category !== undefined ? "true" : undefined}
          {...register("category")}
        />
        {errors.category?.message !== undefined && (
          <p role="alert" className="text-xs text-negative">
            {errors.category.message}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor="watchlist-aum-millions"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Patrimonio (AUM)
          </label>
          <div className="relative">
            <Input
              id="watchlist-aum-millions"
              type="text"
              inputMode="numeric"
              placeholder="Ej. 29450"
              aria-invalid={
                errors.aumMillionsInput !== undefined ? "true" : undefined
              }
              aria-describedby={
                errors.aumMillionsInput !== undefined
                  ? "watchlist-aum-error"
                  : undefined
              }
              className="pr-9 text-right tabular-nums"
              {...register("aumMillionsInput")}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted"
            >
              M
            </span>
          </div>
          {errors.aumMillionsInput?.message !== undefined && (
            <p
              id="watchlist-aum-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.aumMillionsInput.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-aum-currency"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Divisa AUM
          </label>
          <Input
            id="watchlist-aum-currency"
            placeholder="EUR"
            maxLength={12}
            className="font-mono uppercase"
            aria-invalid={
              errors.aumCurrency !== undefined ? "true" : undefined
            }
            {...register("aumCurrency")}
          />
          {errors.aumCurrency?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.aumCurrency.message}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5 sm:max-w-[240px]">
        <label
          htmlFor="watchlist-dividend-yield"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Rentabilidad por dividendo (%)
        </label>
        <div className="relative">
          <Input
            id="watchlist-dividend-yield"
            type="text"
            inputMode="decimal"
            placeholder="Ej. 1,85"
            aria-invalid={
              errors.dividendYieldInput !== undefined ? "true" : undefined
            }
            aria-describedby={
              errors.dividendYieldInput !== undefined
                ? "watchlist-dividend-yield-error"
                : undefined
            }
            className="pr-8 text-right tabular-nums"
            {...register("dividendYieldInput")}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
          >
            %
          </span>
        </div>
        {errors.dividendYieldInput?.message !== undefined && (
          <p
            id="watchlist-dividend-yield-error"
            role="alert"
            className="text-xs text-negative"
          >
            {errors.dividendYieldInput.message}
          </p>
        )}
      </div>
    </section>
  );
}
