import { ArrowDown, ArrowUp } from "lucide-react";
import { Fragment, useState } from "react";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import {
  getHoldingSourceTag,
  resolveShortVehicleLabel,
} from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { Badge } from "@/ui/components/ui/badge";

const INITIAL_VISIBLE_HOLDINGS = 10;

export interface XRayOverlapHoldingsTableProps {
  readonly scope: MarketDataScope;
  readonly holdings: XRayOverlapResponseDto["holdings"];
  readonly totalHoldingsCount: number;
  readonly coveredCount: number;
}

type HoldingBreakdownItem =
  XRayOverlapResponseDto["holdings"][number]["breakdown"][number];

function HoldingBreakdownCell({
  breakdown,
}: {
  readonly breakdown: readonly HoldingBreakdownItem[];
}) {
  return (
    <span className="leading-relaxed">
      {breakdown.map((item, idx) => {
        const sourceTag = getHoldingSourceTag(item.source);
        const tagClass =
          item.source === "manual"
            ? "font-medium text-positive-text"
            : "font-medium text-brand";
        const baseText = `${idx > 0 ? " · " : ""}${resolveShortVehicleLabel(item)} ${formatBpsToPercent(item.instrumentWeightBps)}`;
        return (
          <Fragment key={`${item.instrumentId}-${idx}`}>
            {baseText}
            {sourceTag !== null && (
              <>
                {" "}
                <span className={tagClass}>{sourceTag}</span>
              </>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

export function XRayOverlapHoldingsTable({
  scope,
  holdings,
  totalHoldingsCount,
  coveredCount,
}: XRayOverlapHoldingsTableProps) {
  const [showAll, setShowAll] = useState(false);

  const canToggle = holdings.length > INITIAL_VISIBLE_HOLDINGS;
  const visibleHoldings =
    showAll || !canToggle
      ? holdings
      : holdings.slice(0, INITIAL_VISIBLE_HOLDINGS);
  const effectiveTotal = Math.max(totalHoldingsCount, holdings.length);
  const countColumnLabel =
    scope === "analysis" ? "En vehículos" : "En instrumentos";

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Empresas repetidas y concentración oculta
        </h2>
        {holdings.length > 0 && (
          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-ink-secondary tabular-nums">
              Mostrando {visibleHoldings.length} de {effectiveTotal}
            </span>
            {canToggle && (
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="cursor-pointer text-xs font-medium text-brand transition-colors hover:text-brand-hover tabular-nums"
              >
                {showAll ? "Mostrar menos" : `Ver todas (${holdings.length})`}
              </button>
            )}
          </div>
        )}
      </div>

      {holdings.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] leading-relaxed text-ink-secondary">
          Sin posiciones registradas en los instrumentos cubiertos. Puedes
          añadir posiciones manualmente pulsando en cualquier vehículo de la
          banda de cobertura superior.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  <th scope="col" className="pb-2.5 pr-3 font-semibold">
                    Compañía
                  </th>
                  <th scope="col" className="pb-2.5 px-3 font-semibold">
                    {countColumnLabel}
                  </th>
                  <th scope="col" className="pb-2.5 px-3 font-semibold">
                    Desglose por vehículo
                  </th>
                  <th
                    scope="col"
                    className="pb-2.5 pl-3 text-right font-semibold"
                  >
                    Peso combinado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleHoldings.map((holding) => {
                  const companyLabel =
                    holding.symbol !== null
                      ? `${holding.name} (${holding.symbol})`
                      : holding.name;
                  const isRepeated = holding.instrumentsCount >= 2;
                  return (
                    <tr
                      key={holding.canonicalKey}
                      className="transition-colors hover:bg-surface-hover/50"
                    >
                      <td className="py-3 pr-3 font-medium text-ink-primary">
                        {companyLabel}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant={isRepeated ? "brand" : "neutral"}
                          className="tabular-nums"
                        >
                          {holding.instrumentsCount} de {coveredCount}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-secondary tabular-nums">
                        <HoldingBreakdownCell breakdown={holding.breakdown} />
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-ink-primary tabular-nums">
                        {formatBpsToPercent(holding.combinedWeightBps)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {canToggle && (
            <div className="flex justify-center border-t border-border/70 pt-3">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand transition-colors hover:text-brand-hover tabular-nums"
              >
                {showAll ? (
                  <>
                    <span>Mostrar solo 10 posiciones</span>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <span>Mostrar las {holdings.length} posiciones</span>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
