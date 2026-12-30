import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { MarketFundSheetDto } from "@/shared/contracts/market-fund-sheet.contract";
import { formatAumMillions, formatBpsToPercent } from "@/shared/formatters";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { formatIsoDateShortEs } from "@/ui/components/domain/historical/historical-utils";
import { MarketFundRange52wCard } from "@/ui/components/domain/market-sheet/MarketFundRange52wCard";
import {
  formatIntegerCountEs,
  formatPriceWithCurrency,
  formatTerComparisonDelta,
} from "@/ui/components/domain/market-sheet/market-sheet-formatters";
import { buildFundProfileItems } from "@/ui/components/domain/market-sheet/market-sheet-tables.helpers";
import { Button } from "@/ui/components/ui/button";

export interface MarketFundOverviewCardsProps {
  readonly sheet: MarketFundSheetDto;
}

const DESCRIPTION_COLLAPSE_LIMIT = 240;

export function MarketFundOverviewCards({
  sheet,
}: MarketFundOverviewCardsProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const terBadge = formatTerComparisonDelta(sheet.terBps, sheet.categoryTerBps);
  const profileItems = buildFundProfileItems(sheet);
  const description = sheet.description?.trim() ?? "";
  const isLong = description.length > DESCRIPTION_COLLAPSE_LIMIT;
  const visibleDescription =
    isLong && !isExpanded
      ? `${description.slice(0, DESCRIPTION_COLLAPSE_LIMIT).trimEnd()}…`
      : description;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Último precio / VL"
          value={formatPriceWithCurrency(sheet.lastPriceText, sheet.currency)}
          subtitle={
            sheet.lastPriceDate !== null
              ? `Cierre: ${formatIsoDateShortEs(sheet.lastPriceDate)}`
              : "Precio de mercado"
          }
        />
        <KpiCard
          title="Coste anual (TER)"
          value={formatBpsToPercent(sheet.terBps)}
          subtitle={
            sheet.categoryTerBps !== null
              ? `Media categoría: ${formatBpsToPercent(sheet.categoryTerBps)}`
              : "Sin referencia de categoría"
          }
          badge={
            terBadge !== null ? (
              <PercentBadge variant={terBadge.variant}>
                {terBadge.label}
              </PercentBadge>
            ) : undefined
          }
        />
        <KpiCard
          title="Patrimonio (AUM)"
          value={formatAumMillions(
            sheet.aumMillions,
            sheet.aumCurrency ?? sheet.currency,
          )}
          subtitle={
            sheet.averageVolume !== null
              ? `Vol. medio: ${formatIntegerCountEs(sheet.averageVolume)}`
              : "Activos bajo gestión"
          }
        />
        <KpiCard
          title="Rentab. por dividendo"
          value={formatBpsToPercent(sheet.dividendYieldBps)}
          subtitle={
            sheet.annualHoldingsTurnoverBps !== null
              ? `Rotación anual: ${formatBpsToPercent(sheet.annualHoldingsTurnoverBps)}`
              : "Rotación anual: N/D"
          }
        />
      </div>

      <MarketFundRange52wCard sheet={sheet} />

      {(profileItems.length > 0 || description.length > 0) && (
        <section className="space-y-4 rounded-card border border-border bg-surface p-6 shadow-card">
          {profileItems.length > 0 && (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {profileItems.map((item) => (
                <div key={item.label} className="space-y-1">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                    {item.label}
                  </dt>
                  <dd className="text-[13px] font-medium text-ink-primary">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {description.length > 0 && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-[13px] leading-relaxed text-ink-secondary">
                {visibleDescription}
              </p>
              {isLong && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 text-xs"
                  onClick={() => setIsExpanded((prev) => !prev)}
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Ocultar descripción
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Ver descripción completa
                    </>
                  )}
                </Button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
