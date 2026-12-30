import type { MarketFundSheetDto } from "@/shared/contracts/market-fund-sheet.contract";
import {
  compute52WeekPositionPercent,
  formatPriceWithCurrency,
} from "@/ui/components/domain/market-sheet/market-sheet-formatters";

export interface MarketFundRange52wCardProps {
  readonly sheet: MarketFundSheetDto;
}

export function MarketFundRange52wCard({ sheet }: MarketFundRange52wCardProps) {
  const hasRange =
    sheet.fiftyTwoWeekLowText !== null && sheet.fiftyTwoWeekHighText !== null;
  const hasAverages =
    sheet.fiftyDayAvgText !== null || sheet.twoHundredDayAvgText !== null;

  if (!hasRange && !hasAverages) {
    return null;
  }

  const positionPct = compute52WeekPositionPercent(
    sheet.fiftyTwoWeekLowText,
    sheet.fiftyTwoWeekHighText,
    sheet.lastPriceText,
  );

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <h3 className="font-display text-[15px] font-semibold tracking-tight text-ink-primary">
        Rango 52 semanas y medias móviles
      </h3>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        {hasRange && (
          <div className="space-y-2.5 lg:col-span-7">
            <div className="flex items-center justify-between text-xs text-ink-secondary tabular-nums">
              <span>
                Mín. 52s:{" "}
                <strong className="font-semibold text-ink-primary">
                  {formatPriceWithCurrency(
                    sheet.fiftyTwoWeekLowText,
                    sheet.currency,
                  )}
                </strong>
              </span>
              <span>
                Máx. 52s:{" "}
                <strong className="font-semibold text-ink-primary">
                  {formatPriceWithCurrency(
                    sheet.fiftyTwoWeekHighText,
                    sheet.currency,
                  )}
                </strong>
              </span>
            </div>

            <div className="relative h-2.5 w-full rounded-full bg-surface-subtle">
              <div className="h-full w-full rounded-full bg-gradient-to-r from-border-strong/50 via-action/40 to-brand/70" />
              {positionPct !== null && (
                <div
                  role="img"
                  aria-label={`Precio actual en el ${positionPct}% del rango de 52 semanas`}
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand shadow-card"
                  style={{ left: `${positionPct}%` }}
                />
              )}
            </div>

            {positionPct !== null && (
              <p className="text-xs text-ink-muted tabular-nums">
                Posición actual en rango anual: {positionPct}%
              </p>
            )}
          </div>
        )}

        {hasAverages && (
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-control border border-border bg-canvas/50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Media 50 días
              </p>
              <p className="mt-1 font-display text-base font-semibold text-ink-primary tabular-nums">
                {formatPriceWithCurrency(sheet.fiftyDayAvgText, sheet.currency)}
              </p>
            </div>
            <div className="rounded-control border border-border bg-canvas/50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Media 200 días
              </p>
              <p className="mt-1 font-display text-base font-semibold text-ink-primary tabular-nums">
                {formatPriceWithCurrency(
                  sheet.twoHundredDayAvgText,
                  sheet.currency,
                )}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
