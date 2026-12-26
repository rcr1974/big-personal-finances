import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import {
  formatMonthYearLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import type { RollingWindowOption } from "@/ui/components/domain/historical/quantitative/rolling-returns.helpers";
import { cn } from "@/ui/lib/utils";

export interface RollingReturnsSummaryTableProps {
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly windowMonths: RollingWindowOption;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
}

function ExtremeCell({
  extreme,
  tone,
}: {
  readonly extreme: { readonly endMonth: string; readonly cagrBps: number } | null;
  readonly tone: "worst" | "best";
}) {
  if (extreme === null) return <span className="text-ink-muted">N/D</span>;
  const colorClass =
    tone === "worst"
      ? extreme.cagrBps < 0
        ? "text-negative"
        : "text-negative/90"
      : getReturnToneClass(extreme.cagrBps);

  return (
    <div>
      <div className={cn("font-semibold", colorClass)}>
        {formatBpsToPercent(extreme.cagrBps, { decimals: 2, showSign: true })}
      </div>
      <div className="text-[11px] text-ink-muted">
        {formatMonthYearLabel(extreme.endMonth)}
      </div>
    </div>
  );
}

export function RollingReturnsSummaryTable({
  rows,
  windowMonths,
  colorByInstrumentId,
}: RollingReturnsSummaryTableProps) {
  if (rows.length === 0) return null;

  return (
    <div className="overflow-x-auto border-t border-border">
      <table className="w-full min-w-[680px] border-collapse text-left">
        <thead>
          <tr className="border-b border-border bg-surface-subtle/50 text-[11px] font-semibold tracking-[0.02em] text-ink-secondary">
            <th scope="col" className="px-6 py-3">
              Instrumento
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Ventanas válidas
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Peor CAGR móvil
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Mediana
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Mejor CAGR móvil
            </th>
            <th scope="col" className="px-6 py-3 text-right">
              % ventanas positivas
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-[13px]">
          {rows.map((row) => {
            const summary = windowMonths === 36 ? row.rolling3y : row.rolling5y;
            const color =
              colorByInstrumentId.get(row.instrument.id) ??
              "var(--color-series-1)";
            const hasWindows = summary.windowsCount > 0;
            const positiveTone =
              summary.positiveWindowsRatio !== null &&
              summary.positiveWindowsRatio >= 0.999
                ? "text-positive-text font-semibold"
                : "text-ink-primary font-medium";

            return (
              <tr
                key={row.instrument.id}
                className="transition-colors hover:bg-surface-hover/40"
              >
                <td className="px-6 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-medium text-ink-primary">
                      {row.instrument.name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right text-ink-secondary tabular-nums">
                  {summary.windowsCount}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums">
                  <ExtremeCell
                    extreme={hasWindows ? summary.worst : null}
                    tone="worst"
                  />
                </td>
                <td className="px-4 py-3.5 text-right font-medium text-ink-primary tabular-nums">
                  {hasWindows
                    ? formatBpsToPercent(summary.medianBps, {
                        decimals: 2,
                        showSign: true,
                      })
                    : "N/D"}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums">
                  <ExtremeCell
                    extreme={hasWindows ? summary.best : null}
                    tone="best"
                  />
                </td>
                <td
                  className={cn(
                    "px-6 py-3.5 text-right tabular-nums",
                    hasWindows ? positiveTone : "text-ink-muted",
                  )}
                >
                  {hasWindows && summary.positiveWindowsRatio !== null
                    ? formatRatioToPercent(summary.positiveWindowsRatio, {
                        decimals: 1,
                      })
                    : "N/D"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
