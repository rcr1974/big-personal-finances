import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { XRAY_PAIR_LEVEL_META } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { Badge } from "@/ui/components/ui/badge";

export interface XRayPairOverlapTableProps {
  readonly scope: MarketDataScope;
  readonly pairOverlaps: XRayOverlapResponseDto["pairOverlaps"];
}

export function XRayPairOverlapTable({
  scope,
  pairOverlaps,
}: XRayPairOverlapTableProps) {
  const pairColumnLabel =
    scope === "analysis" ? "Par de vehículos" : "Par de instrumentos";

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Solapamiento por pares (sobre Top 10)
        </h2>
      </div>

      {pairOverlaps.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] leading-relaxed text-ink-secondary">
          Se necesitan al menos 2 instrumentos con Top 10 publicado por Yahoo
          Finance para calcular el solapamiento por pares.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th scope="col" className="pb-2.5 pr-4 font-semibold">
                  {pairColumnLabel}
                </th>
                <th scope="col" className="pb-2.5 px-4 text-right font-semibold">
                  Empresas en común
                </th>
                <th scope="col" className="pb-2.5 pl-4 text-right font-semibold">
                  Solapamiento mínimo Top 10
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pairOverlaps.map((pair) => {
                const levelMeta = XRAY_PAIR_LEVEL_META[pair.level];
                return (
                  <tr
                    key={`${pair.instrumentAId}-${pair.instrumentBId}`}
                    className="transition-colors hover:bg-surface-hover/50"
                  >
                    <td className="py-3 pr-4 font-medium text-ink-primary">
                      {pair.instrumentAName} ↔ {pair.instrumentBName}
                    </td>
                    <td className="py-3 px-4 text-right text-ink-secondary tabular-nums">
                      {pair.commonHoldingsCount} de 10
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        <span className="font-semibold text-ink-primary tabular-nums">
                          {formatBpsToPercent(pair.minOverlapBps)}
                        </span>
                        <Badge variant={levelMeta.badgeVariant}>
                          {levelMeta.label}
                        </Badge>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
