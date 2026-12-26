import { ShieldAlert } from "lucide-react";
import type {
  CrisisEpisodeDto,
  InstrumentQuantitativeRowDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";
import {
  formatCrisisEpisodePeriod,
  formatCrisisRecoverySubtitle,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { cn } from "@/ui/lib/utils";

export interface CrisisEpisodesTableProps {
  readonly episodes: readonly CrisisEpisodeDto[];
  readonly benchmarkInstrumentId: string | null;
  readonly benchmarkName: string | null;
  readonly benchmarkHasMonthlyData: boolean;
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly isLoading: boolean;
}

export function CrisisEpisodesTable({
  episodes,
  benchmarkInstrumentId,
  benchmarkName,
  benchmarkHasMonthlyData,
  selectedRows,
  isLoading,
}: CrisisEpisodesTableProps) {
  if (isLoading) {
    return <TableSkeleton rows={3} columns={5} />;
  }

  const comparisonInstruments = selectedRows.filter(
    (row) => row.instrument.id !== benchmarkInstrumentId,
  );

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Comportamiento en episodios de crisis (DD ≤ -10%)
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-secondary">
          Caída máxima acumulada de cada instrumento durante los episodios de
          corrección del benchmark
        </p>
      </div>

      {!benchmarkHasMonthlyData ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Requiere serie mensual del benchmark"
          description="Importa la serie mensual del benchmark para detectar episodios de caída (DD ≤ -10%) y comparar su comportamiento."
          className="border-0 py-8 shadow-none"
        />
      ) : episodes.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Sin episodios de crisis (DD ≤ -10%) en este rango"
          description="El benchmark seleccionado no ha sufrido caídas acumuladas iguales o superiores al 10% durante el periodo analizado."
          className="border-0 py-8 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold tracking-[0.02em] text-ink-secondary">
                <th scope="col" className="px-6 py-3">
                  Episodio de crisis
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  {benchmarkName ?? "Benchmark"} (BM)
                </th>
                {comparisonInstruments.map((row) => (
                  <th
                    key={row.instrument.id}
                    scope="col"
                    className="px-4 py-3 text-right"
                  >
                    <span className="inline-block max-w-[160px] truncate align-bottom">
                      {row.instrument.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-[13px]">
              {episodes.map((episode) => {
                const resultsById = new Map(
                  episode.instrumentResults.map((res) => [
                    res.instrumentId,
                    res,
                  ]),
                );

                return (
                  <tr
                    key={episode.id}
                    className="transition-colors hover:bg-surface-hover/50"
                  >
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-ink-primary">
                        {formatCrisisEpisodePeriod(episode)}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {formatCrisisRecoverySubtitle(episode)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-negative tabular-nums">
                      {formatBpsToPercent(episode.benchmarkDrawdownBps, {
                        decimals: 1,
                      })}
                    </td>
                    {comparisonInstruments.map((row) => {
                      const res = resultsById.get(row.instrument.id);
                      const drawdownBps = res?.drawdownBps ?? null;
                      return (
                        <td
                          key={`${episode.id}-${row.instrument.id}`}
                          className={cn(
                            "px-4 py-3.5 text-right font-medium tabular-nums",
                            getReturnToneClass(drawdownBps),
                          )}
                        >
                          {formatBpsToPercent(drawdownBps, { decimals: 1 })}
                        </td>
                      );
                    })}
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
