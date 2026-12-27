import type { XRayOverlapResponseDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { formatHoldingBreakdown } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { Badge } from "@/ui/components/ui/badge";

export interface XRayOverlapHoldingsTableProps {
  readonly holdings: XRayOverlapResponseDto["holdings"];
  readonly coveredCount: number;
}

export function XRayOverlapHoldingsTable({
  holdings,
  coveredCount,
}: XRayOverlapHoldingsTableProps) {
  const countLabel =
    holdings.length === 1
      ? "1 posición principal"
      : `${holdings.length} principales`;

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Empresas repetidas y concentración oculta
        </h2>
        {holdings.length > 0 && (
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {countLabel}
          </span>
        )}
      </div>

      {holdings.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] leading-relaxed text-ink-secondary">
          Sin posiciones Top 10 publicadas por Yahoo Finance en los instrumentos
          cubiertos. Es habitual cuando los fondos solo reportan desglose
          sectorial.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th scope="col" className="pb-2.5 pr-3 font-semibold">
                  Compañía
                </th>
                <th scope="col" className="pb-2.5 px-3 font-semibold">
                  En fondos
                </th>
                <th scope="col" className="pb-2.5 px-3 font-semibold">
                  Desglose por vehículo
                </th>
                <th scope="col" className="pb-2.5 pl-3 text-right font-semibold">
                  Peso combinado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {holdings.map((holding) => {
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
                      {formatHoldingBreakdown(holding.breakdown)}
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
      )}
    </section>
  );
}
