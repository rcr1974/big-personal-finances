import { Grid2x2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  CorrelationCellDto,
  CorrelationMatrixDto,
  InstrumentQuantitativeRowDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { EmptyState } from "@/ui/components/EmptyState";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import {
  buildCorrelationTooltipCopy,
  type CorrelationTooltipCopy,
  MAX_CORRELATION_INSTRUMENTS,
  resolveDefaultCorrelationInstrumentIds,
} from "@/ui/components/domain/historical/quantitative/correlation-heatmap.helpers";
import { CorrelationInstrumentPicker } from "@/ui/components/domain/historical/quantitative/CorrelationInstrumentPicker";
import { CorrelationMatrixGrid } from "@/ui/components/domain/historical/quantitative/CorrelationMatrixGrid";

function resolveActiveCorrelationTooltip(
  activeKey: string | null,
  visibleRows: readonly InstrumentQuantitativeRowDto[],
  cellLookup: ReadonlyMap<string, CorrelationCellDto>,
): CorrelationTooltipCopy | null {
  if (activeKey === null) {
    return null;
  }
  const [activeRowId, activeColId] = activeKey.split("::");
  const activeRow = visibleRows.find((item) => item.instrument.id === activeRowId);
  const activeCol = visibleRows.find((item) => item.instrument.id === activeColId);
  if (activeRow === undefined || activeCol === undefined) {
    return null;
  }
  const activeCell = cellLookup.get(activeKey);
  return buildCorrelationTooltipCopy({
    rowName: activeRow.instrument.name,
    colName: activeCol.instrument.name,
    correlation: activeCell?.correlation ?? null,
    commonMonthsCount: activeCell?.commonMonthsCount ?? 0,
    isLowSample: activeCell?.isLowSample ?? false,
  });
}

function useCorrelationSelection(
  rows: readonly InstrumentQuantitativeRowDto[],
  benchmarkInstrumentId: string | null,
) {
  const eligibleRows = useMemo(
    () => rows.filter((row) => row.risk.hasSufficientMonthlyData),
    [rows],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    resolveDefaultCorrelationInstrumentIds(rows, benchmarkInstrumentId),
  );
  const [isCustomized, setIsCustomized] = useState(false);

  useEffect(() => {
    const eligibleSet = new Set(eligibleRows.map((row) => row.instrument.id));
    setSelectedIds((prev) =>
      isCustomized
        ? prev.filter((id) => eligibleSet.has(id)).slice(0, MAX_CORRELATION_INSTRUMENTS)
        : resolveDefaultCorrelationInstrumentIds(rows, benchmarkInstrumentId),
    );
  }, [eligibleRows, rows, benchmarkInstrumentId, isCustomized]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleRows = useMemo(
    () =>
      selectedIds
        .map((id) => eligibleRows.find((row) => row.instrument.id === id))
        .filter((row): row is InstrumentQuantitativeRowDto => row !== undefined),
    [eligibleRows, selectedIds],
  );

  function handleToggle(id: string) {
    setIsCustomized(true);
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length >= MAX_CORRELATION_INSTRUMENTS
          ? prev
          : [...prev, id],
    );
  }

  function handleRestoreDefaults() {
    setIsCustomized(false);
    setSelectedIds(resolveDefaultCorrelationInstrumentIds(rows, benchmarkInstrumentId));
  }

  return {
    eligibleRows,
    selectedSet,
    visibleRows,
    isCustomized,
    handleToggle,
    handleRestoreDefaults,
  };
}

export interface CorrelationHeatmapCardProps {
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly matrix: CorrelationMatrixDto;
  readonly benchmarkInstrumentId: string | null;
  readonly isLoading: boolean;
  readonly onImportYahoo?: (() => void) | undefined;
}

export function CorrelationHeatmapCard({
  rows,
  matrix,
  benchmarkInstrumentId,
  isLoading,
  onImportYahoo,
}: CorrelationHeatmapCardProps) {
  const selection = useCorrelationSelection(rows, benchmarkInstrumentId);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const cellLookup = useMemo(
    () =>
      new Map<string, CorrelationCellDto>(
        matrix.cells.map((c) => [`${c.rowInstrumentId}::${c.colInstrumentId}`, c]),
      ),
    [matrix.cells],
  );

  if (isLoading) return <TableSkeleton rows={4} columns={5} />;

  const activeTooltip = resolveActiveCorrelationTooltip(
    activeKey,
    selection.visibleRows,
    cellLookup,
  );

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-6 py-4">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Matriz de correlación mensual (-1 a +1)
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            Correlación de Pearson sobre meses comunes (mín. 12 meses)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {selection.eligibleRows.length >= 2 && (
            <CorrelationInstrumentPicker
              eligibleRows={selection.eligibleRows}
              selectedSet={selection.selectedSet}
              benchmarkInstrumentId={benchmarkInstrumentId}
              isCustomized={selection.isCustomized}
              onToggle={selection.handleToggle}
              onRestoreDefaults={selection.handleRestoreDefaults}
            />
          )}
          <div className="flex items-center gap-2 text-xs text-ink-muted tabular-nums">
            <span>-1,00</span>
            <span aria-hidden="true" className="h-2.5 w-24 rounded-full bg-gradient-to-r from-negative-soft via-surface-subtle to-brand" />
            <span>+1,00</span>
          </div>
        </div>
      </div>

      {selection.eligibleRows.length < 2 ? (
        <EmptyState
          icon={<Grid2x2 className="h-5 w-5" />}
          title="Se necesitan al menos 2 instrumentos con serie mensual"
          description="Importa series mensuales (mínimo 12 meses) para al menos dos instrumentos y comparar su correlación histórica."
          {...(onImportYahoo !== undefined ? { action: { label: "Importar Yahoo", onClick: onImportYahoo } } : {})}
          className="border-0 py-8 shadow-none"
        />
      ) : selection.visibleRows.length < 2 ? (
        <EmptyState
          icon={<Grid2x2 className="h-5 w-5" />}
          title="Selecciona al menos 2 instrumentos"
          description="Usa el selector superior para mostrar al menos dos instrumentos en la matriz."
          action={{ label: "Restaurar selección", onClick: selection.handleRestoreDefaults }}
          className="border-0 py-8 shadow-none"
        />
      ) : (
        <CorrelationMatrixGrid
          visibleRows={selection.visibleRows}
          cellLookup={cellLookup}
          activeKey={activeKey}
          activeTooltip={activeTooltip}
          onActivateCell={setActiveKey}
        />
      )}
    </section>
  );
}
