import { ShieldAlert } from "lucide-react";
import type { CrisisEpisodeDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";
import { formatDiffPp } from "@/ui/components/domain/historical/quantitative/quantitative-detail.helpers";
import {
  formatCrisisEpisodePeriod,
  formatCrisisRecoverySubtitle,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { cn } from "@/ui/lib/utils";

export interface DetailCrisisTableProps {
  readonly instrumentId: string | undefined;
  readonly episodes: readonly CrisisEpisodeDto[];
  readonly benchmarkName: string | null;
  readonly benchmarkHasMonthlyData: boolean;
  readonly isLoading: boolean;
}

export function DetailCrisisTable({
  instrumentId,
  episodes,
  benchmarkName,
  benchmarkHasMonthlyData,
  isLoading,
}: DetailCrisisTableProps) {
  if (isLoading) {
    return <TableSkeleton rows={3} columns={4} />;
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Comportamiento en crisis del benchmark
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-secondary">
          Caída durante episodios de estrés del {benchmarkName ?? "benchmark"}
        </p>
      </div>

      {!benchmarkHasMonthlyData ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Requiere serie mensual del benchmark"
          description="Importa la serie mensual del benchmark para detectar episodios de caída (DD ≤ -10%)."
          className="my-auto border-0 py-8 shadow-none"
        />
      ) : episodes.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Sin episodios de crisis (DD ≤ -10%)"
          description="El benchmark no ha registrado caídas acumuladas iguales o superiores al 10% en el histórico disponible."
          className="my-auto border-0 py-8 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface-subtle/50 text-[11px] font-semibold tracking-[0.02em] text-ink-secondary">
                <th scope="col" className="px-6 py-3">
                  Episodio
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Benchmark
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Instrumento
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Dif. (pp)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-[13px]">
              {episodes.map((episode) => {
                const res = episode.instrumentResults.find(
                  (item) => item.instrumentId === instrumentId,
                );
                const instBps = res?.drawdownBps ?? null;
                const diffBps = res?.diffVsBenchmarkBps ?? null;

                return (
                  <tr
                    key={episode.id}
                    className="transition-colors hover:bg-surface-hover/40"
                  >
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-ink-primary">
                        {formatCrisisEpisodePeriod(episode)}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {formatCrisisRecoverySubtitle(episode)}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-medium text-negative tabular-nums">
                      {formatBpsToPercent(episode.benchmarkDrawdownBps, {
                        decimals: 1,
                      })}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-3.5 text-right font-medium tabular-nums",
                        getReturnToneClass(instBps),
                      )}
                    >
                      {formatBpsToPercent(instBps, { decimals: 1 })}
                    </td>
                    <td
                      className={cn(
                        "px-6 py-3.5 text-right font-semibold tabular-nums",
                        diffBps !== null && diffBps > 0
                          ? "text-positive-text"
                          : diffBps !== null && diffBps < 0
                            ? "text-negative"
                            : "text-ink-secondary",
                      )}
                    >
                      {formatDiffPp(diffBps)}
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
