import { ArrowUpDown, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { matchesInstrumentSearch } from "@/ui/components/domain/historical/historical-utils";
import {
  type QuantitativeSortKey,
  type QuantitativeSortState,
  sortQuantitativeRows,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { QuantitativeMetricsRow } from "@/ui/components/domain/historical/quantitative/QuantitativeMetricsRow";
import { cn } from "@/ui/lib/utils";

interface SortableColumnDef {
  readonly key: QuantitativeSortKey;
  readonly label: string;
  readonly tooltip: string;
  readonly align: "left" | "right";
}

const COLUMNS: readonly SortableColumnDef[] = [
  {
    key: "name",
    label: "Instrumento",
    tooltip: "Nombre del instrumento",
    align: "left",
  },
  {
    key: "monthsCount",
    label: "Meses",
    tooltip: "Número de meses efectivos en el rango seleccionado",
    align: "right",
  },
  {
    key: "cagrBps",
    label: "CAGR",
    tooltip: "Rentabilidad anualizada compuesta calculada sobre meses",
    align: "right",
  },
  {
    key: "volatilityBps",
    label: "Volatilidad",
    tooltip: "Desviación estándar anualizada de los retornos mensuales",
    align: "right",
  },
  {
    key: "maxDrawdownBps",
    label: "Máx. Drawdown",
    tooltip: "Máxima caída desde pico anterior y meses hasta recuperación",
    align: "right",
  },
  {
    key: "sharpeRatio",
    label: "Sharpe",
    tooltip: "Exceso de rentabilidad anualizada frente a Rf por unidad de riesgo",
    align: "right",
  },
  {
    key: "sortinoRatio",
    label: "Sortino",
    tooltip: "Exceso de rentabilidad frente a Rf ajustado solo por volatilidad negativa",
    align: "right",
  },
  {
    key: "calmarRatio",
    label: "Calmar",
    tooltip: "Relación entre CAGR y magnitud del Máximo Drawdown",
    align: "right",
  },
  {
    key: "beta",
    label: "Beta",
    tooltip: "Sensibilidad del instrumento frente a movimientos del benchmark",
    align: "right",
  },
  {
    key: "alphaBps",
    label: "Alpha",
    tooltip: "Alpha anualizado de Jensen frente al benchmark y tasa Rf",
    align: "right",
  },
  {
    key: "rSquaredBps",
    label: "R²",
    tooltip: "Proporción de la varianza explicada por el benchmark (0 a 1)",
    align: "right",
  },
  {
    key: "upsideCaptureBps",
    label: "Captura (Alc. / Baj.)",
    tooltip: "Ratio geométrico Morningstar en meses alcistas / bajistas del benchmark",
    align: "right",
  },
];

export interface QuantitativeMetricsTableProps {
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly benchmarkInstrumentId: string | null;
  readonly riskFreeRateBps: number;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
  readonly searchQuery: string;
  readonly onClearSearch: () => void;
  readonly getInstrumentDetailPath: (instrumentId: string) => string;
  readonly onImportYahoo: (instrumentId: string) => void;
}

export function QuantitativeMetricsTable({
  rows,
  benchmarkInstrumentId,
  riskFreeRateBps,
  colorByInstrumentId,
  isLoading,
  searchQuery,
  onClearSearch,
  getInstrumentDetailPath,
  onImportYahoo,
}: QuantitativeMetricsTableProps) {
  const [sort, setSort] = useState<QuantitativeSortState | null>(null);

  const visibleRows = useMemo(() => {
    const filtered =
      searchQuery.trim().length === 0
        ? rows
        : rows.filter((row) =>
            matchesInstrumentSearch(row.instrument, searchQuery),
          );
    return sortQuantitativeRows(filtered, sort);
  }, [rows, searchQuery, sort]);

  function handleSort(key: QuantitativeSortKey) {
    setSort((prev) => {
      if (prev?.key === key) {
        return { key, direction: prev.direction === "desc" ? "asc" : "desc" };
      }
      return { key, direction: key === "name" ? "asc" : "desc" };
    });
  }

  if (isLoading) {
    return <TableSkeleton rows={5} columns={8} />;
  }

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Métricas de riesgo y calidad frente a benchmark
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-secondary">
          Calculadas sobre retornos mensuales EUR con tasa libre de riesgo Rf ={" "}
          <span className="font-medium tabular-nums">
            {formatBpsToPercent(riskFreeRateBps, { decimals: 2 })}
          </span>
        </p>
      </div>

      {visibleRows.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Sin instrumentos que coincidan con la búsqueda"
          description="Ajusta o limpia el filtro de búsqueda para ver las métricas cuantitativas."
          {...(searchQuery.trim().length > 0
            ? { action: { label: "Limpiar búsqueda", onClick: onClearSearch } }
            : {})}
          className="border-0 py-8 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold tracking-[0.02em] text-ink-secondary">
                {COLUMNS.map((col) => {
                  const isActive = sort?.key === col.key;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={cn(
                        "whitespace-nowrap py-3",
                        col.align === "left"
                          ? "px-4 text-left"
                          : "px-3 text-right",
                      )}
                    >
                      <button
                        type="button"
                        title={col.tooltip}
                        onClick={() => handleSort(col.key)}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                          col.align === "right" && "flex-row-reverse",
                          isActive && "text-brand",
                        )}
                      >
                        <span>{col.label}</span>
                        <ArrowUpDown
                          aria-hidden="true"
                          className={cn(
                            "h-3 w-3 shrink-0",
                            isActive ? "text-brand" : "text-ink-muted/60",
                          )}
                        />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibleRows.map((row) => (
                <QuantitativeMetricsRow
                  key={row.instrument.id}
                  row={row}
                  isSelectedBenchmark={
                    row.instrument.id === benchmarkInstrumentId
                  }
                  color={
                    colorByInstrumentId.get(row.instrument.id) ??
                    "var(--color-series-1)"
                  }
                  detailPath={getInstrumentDetailPath(row.instrument.id)}
                  onImportYahoo={onImportYahoo}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
