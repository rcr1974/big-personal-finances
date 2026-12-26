import { LineChart as LineChartIcon } from "lucide-react";
import { useMemo } from "react";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { EmptyState } from "@/ui/components/EmptyState";
import { HistoricalSeriesChip } from "@/ui/components/domain/historical/AnnualChartSeriesControls";
import { QuantitativeSeriesPickerPopover } from "@/ui/components/domain/historical/quantitative/QuantitativeSeriesPickerPopover";
import { RollingReturnsChartCanvas } from "@/ui/components/domain/historical/quantitative/RollingReturnsChartCanvas";
import {
  buildRollingChartData,
  type RollingWindowOption,
} from "@/ui/components/domain/historical/quantitative/rolling-returns.helpers";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { cn } from "@/ui/lib/utils";

const WINDOW_OPTIONS: readonly { readonly value: RollingWindowOption; readonly label: string }[] = [
  { value: 36, label: "3 años (36 m)" },
  { value: 60, label: "5 años (60 m)" },
];

export interface RollingReturnsChartProps {
  readonly windowMonths: RollingWindowOption;
  readonly onChangeWindowMonths: (next: RollingWindowOption) => void;
  readonly eligibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedSet: ReadonlySet<string>;
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
  readonly onToggleSeries: (instrumentId: string) => void;
  readonly onRemoveSeries: (instrumentId: string) => void;
  readonly onRestoreDefaults: () => void;
}

export function RollingReturnsChart({
  windowMonths,
  onChangeWindowMonths,
  eligibleRows,
  selectedRows,
  selectedSet,
  benchmarkInstrumentId,
  colorByInstrumentId,
  isLoading,
  onToggleSeries,
  onRemoveSeries,
  onRestoreDefaults,
}: RollingReturnsChartProps) {
  const chartData = useMemo(
    () => buildRollingChartData(selectedRows, windowMonths),
    [selectedRows, windowMonths],
  );

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Retornos móviles anualizados (Rolling Returns)
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            CAGR en ventanas consecutivas sin huecos
          </p>
        </div>
        <div
          role="group"
          aria-label="Ventana de retornos móviles"
          className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {WINDOW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={windowMonths === option.value}
              onClick={() => onChangeWindowMonths(option.value)}
              className={cn(
                "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                windowMonths === option.value
                  ? "bg-brand-soft font-semibold text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div role="status" aria-label="Cargando gráfica" className="flex h-64 items-end gap-3 pt-4">
          <Skeleton className="h-28 w-full rounded-sm" />
          <Skeleton className="h-44 w-full rounded-sm" />
          <Skeleton className="h-36 w-full rounded-sm" />
          <Skeleton className="h-52 w-full rounded-sm" />
        </div>
      ) : (
        <>
          {eligibleRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" aria-label="Series visibles en retornos móviles">
              {selectedRows.map((row) => (
                <HistoricalSeriesChip
                  key={row.instrument.id}
                  name={row.instrument.name}
                  isBenchmark={row.instrument.id === benchmarkInstrumentId}
                  color={colorByInstrumentId.get(row.instrument.id) ?? "var(--color-series-1)"}
                  benchmarkSuffix="(Benchmark)"
                  indicatorVariant="dot"
                  removeActionLabel={`Quitar ${row.instrument.name}`}
                  onRemove={() => onRemoveSeries(row.instrument.id)}
                />
              ))}
              <QuantitativeSeriesPickerPopover
                eligibleRows={eligibleRows}
                selectedSet={selectedSet}
                selectedCount={selectedRows.length}
                benchmarkInstrumentId={benchmarkInstrumentId}
                colorByInstrumentId={colorByInstrumentId}
                onToggle={onToggleSeries}
              />
            </div>
          )}

          {selectedRows.length === 0 ? (
            <EmptyState
              icon={<LineChartIcon className="h-5 w-5" />}
              title="Ninguna serie seleccionada"
              description="Selecciona al menos un instrumento con serie mensual para visualizar sus retornos móviles."
              action={{ label: "Restaurar selección", onClick: onRestoreDefaults }}
              className="border-0 py-8 shadow-none"
            />
          ) : chartData.length === 0 ? (
            <EmptyState
              icon={<LineChartIcon className="h-5 w-5" />}
              title={`Sin ventanas consecutivas de ${windowMonths} meses en este rango`}
              description={
                windowMonths === 60
                  ? "Prueba cambiando a 3 años (36 m) o amplía el rango temporal para ver ventanas completas."
                  : "Se necesitan al menos 36 meses consecutivos sin huecos para calcular retornos móviles."
              }
              className="border-0 py-8 shadow-none"
            />
          ) : (
            <RollingReturnsChartCanvas
              chartData={chartData}
              selectedRows={selectedRows}
              windowMonths={windowMonths}
              benchmarkInstrumentId={benchmarkInstrumentId}
              colorByInstrumentId={colorByInstrumentId}
            />
          )}
        </>
      )}
    </div>
  );
}
