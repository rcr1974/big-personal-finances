import type { SplitEvent } from "@/shared/contracts/dividends.contract";
import { formatSplitFactor } from "@/ui/components/domain/historical/dividends/dividends-formatters";
import { formatIsoDateShortEs } from "@/ui/components/domain/historical/historical-utils";

export interface SplitsHistoryCardProps {
  readonly splits: readonly SplitEvent[];
}

export function SplitsHistoryCard({ splits }: SplitsHistoryCardProps) {
  const orderedSplits = [...splits].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  return (
    <section className="flex h-full flex-col justify-between gap-5 rounded-card border border-border bg-surface p-6 shadow-card">
      <div>
        <h2 className="mb-5 font-display text-lg font-semibold tracking-tight text-ink-primary">
          Historial de splits
        </h2>

        {orderedSplits.length === 0 ? (
          <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-5 text-[13px] text-ink-secondary">
            No se han registrado splits en el período consultado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  <th scope="col" className="pb-2.5 pr-3 font-semibold">
                    Fecha
                  </th>
                  <th
                    scope="col"
                    className="pb-2.5 px-3 text-right font-semibold"
                  >
                    Ratio
                  </th>
                  <th
                    scope="col"
                    className="pb-2.5 pl-3 text-right font-semibold"
                  >
                    Factor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orderedSplits.map((split, index) => (
                  <tr key={`${split.date}-${split.splitRatio}-${index}`}>
                    <td className="py-3 pr-3 text-ink-primary tabular-nums">
                      {formatIsoDateShortEs(split.date)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-ink-primary tabular-nums">
                      {split.splitRatio}
                    </td>
                    <td className="py-3 pl-3 text-right font-medium text-ink-secondary tabular-nums">
                      {formatSplitFactor(split.numerator, split.denominator)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="rounded-control border border-border bg-surface-subtle/60 p-3.5 text-xs leading-relaxed text-ink-secondary">
        Los importes históricos de dividendos reportados por Yahoo Finance ya
        incorporan el ajuste por splits para mantener la comparabilidad de la
        serie.
      </p>
    </section>
  );
}
