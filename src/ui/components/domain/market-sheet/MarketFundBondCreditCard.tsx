import type { MarketFundBondMetrics } from "@/shared/contracts/market-fund-sheet.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { formatSignedHundredths } from "@/ui/components/domain/market-sheet/market-sheet-formatters";
import {
  buildBondRatingBars,
  hasAnyBondMetrics,
} from "@/ui/components/domain/market-sheet/market-sheet-tables.helpers";
import { Badge } from "@/ui/components/ui/badge";

export interface MarketFundBondCreditCardProps {
  readonly bondMetrics: MarketFundBondMetrics | null;
}

export function MarketFundBondCreditCard({
  bondMetrics,
}: MarketFundBondCreditCardProps) {
  if (!hasAnyBondMetrics(bondMetrics) || bondMetrics === null) {
    return null;
  }

  const ratingBars = buildBondRatingBars(bondMetrics.ratings);
  const maxBps = ratingBars.reduce(
    (max, item) => (item.bps > max ? item.bps : max),
    1,
  );

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-[15px] font-semibold tracking-tight text-ink-primary">
            Calidad crediticia y renta fija
          </h3>
          <p className="text-[13px] text-ink-secondary">
            Distribución por rating crediticio (AAA a &lt;B)
          </p>
        </div>
        {bondMetrics.creditQuality !== null && (
          <Badge variant="brand">Calidad: {bondMetrics.creditQuality}</Badge>
        )}
      </div>

      {(bondMetrics.effectiveDurationHundredths !== null ||
        bondMetrics.effectiveMaturityHundredths !== null) && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-control border border-border bg-canvas/50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-ink-muted">
              Duración efectiva
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink-primary tabular-nums">
              {formatSignedHundredths(bondMetrics.effectiveDurationHundredths, {
                suffix: " años",
              })}
            </p>
          </div>
          <div className="rounded-control border border-border bg-canvas/50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-ink-muted">
              Vencimiento medio
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink-primary tabular-nums">
              {formatSignedHundredths(bondMetrics.effectiveMaturityHundredths, {
                suffix: " años",
              })}
            </p>
          </div>
        </div>
      )}

      {ratingBars.length > 0 && (
        <div className="mt-5 space-y-2.5">
          {ratingBars.map((item) => {
            const widthPct = Math.max(2, Math.round((item.bps / maxBps) * 100));
            return (
              <div
                key={item.key}
                className="grid grid-cols-[96px_1fr_64px] items-center gap-3 text-xs"
              >
                <span className="font-medium text-ink-primary">
                  {item.label}
                </span>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className={`h-full rounded-full ${item.barClassName}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <span className="text-right font-semibold tabular-nums text-ink-primary">
                  {formatBpsToPercent(item.bps)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
