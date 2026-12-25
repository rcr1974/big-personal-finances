import { type PointerEvent as ReactPointerEvent, useId } from "react";
import type { ResizeDirection } from "@/ui/components/domain/historical/yahoo-dialog/useResizableDialog";
import type { YahooMonthlyBatchController } from "@/ui/components/domain/historical/yahoo-dialog/useYahooMonthlyBatch";
import type { YahooRangeImportController } from "@/ui/components/domain/historical/yahoo-dialog/useYahooRangeImport";
import type { YahooMarketDataTab } from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";
import { Button } from "@/ui/components/ui/button";
import { DialogFooter } from "@/ui/components/ui/dialog";

const EDGE_AND_CORNER_HANDLES: readonly {
  readonly direction: Exclude<ResizeDirection, "se">;
  readonly label: string;
  readonly className: string;
}[] = [
  {
    direction: "n",
    label: "Redimensionar ventana desde borde superior",
    className: "absolute inset-x-3 top-0 z-30 h-1.5 cursor-ns-resize touch-none",
  },
  {
    direction: "s",
    label: "Redimensionar ventana desde borde inferior",
    className:
      "absolute inset-x-3 bottom-0 z-30 h-1.5 cursor-ns-resize touch-none",
  },
  {
    direction: "w",
    label: "Redimensionar ventana desde borde izquierdo",
    className:
      "absolute inset-y-3 left-0 z-30 w-1.5 cursor-ew-resize touch-none",
  },
  {
    direction: "e",
    label: "Redimensionar ventana desde borde derecho",
    className:
      "absolute inset-y-3 right-0 z-30 w-1.5 cursor-ew-resize touch-none",
  },
  {
    direction: "nw",
    label: "Redimensionar ventana desde esquina superior izquierda",
    className: "absolute left-0 top-0 z-30 h-3 w-3 cursor-nwse-resize touch-none",
  },
  {
    direction: "ne",
    label: "Redimensionar ventana desde esquina superior derecha",
    className:
      "absolute right-0 top-0 z-30 h-3 w-3 cursor-nesw-resize touch-none",
  },
  {
    direction: "sw",
    label: "Redimensionar ventana desde esquina inferior izquierda",
    className:
      "absolute bottom-0 left-0 z-30 h-3 w-3 cursor-nesw-resize touch-none",
  },
];

export interface YahooDialogFooterProps {
  readonly activeTab: YahooMarketDataTab;
  readonly range: YahooRangeImportController;
  readonly batch: YahooMonthlyBatchController;
  readonly isBusy: boolean;
  readonly onCancel: () => void;
}

export function YahooDialogFooter({
  activeTab,
  range,
  batch,
  isBusy,
  onCancel,
}: YahooDialogFooterProps) {
  const replaceAllCheckboxId = useId();
  const batchSaveTickersId = useId();

  return (
    <DialogFooter className="flex-col items-stretch justify-between gap-3 border-t border-border bg-surface px-6 py-4 sm:flex-row sm:items-center">
      {activeTab === "range" ? (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
            <span className="tabular-nums">
              {range.rangePreview !== null
                ? `${range.selectedRangeRows.length} de ${range.rangePreview.totalCount} filas seleccionadas`
                : "0 filas seleccionadas"}
              {range.selectedRangeConflictsCount > 0
                ? ` · ${range.selectedRangeConflictsCount} ${range.selectedRangeConflictsCount === 1 ? "registro existente será sobrescrito" : "registros existentes serán sobrescritos"}`
                : ""}
            </span>
            <label
              htmlFor={replaceAllCheckboxId}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-action select-none"
            >
              <input
                id={replaceAllCheckboxId}
                type="checkbox"
                checked={range.replaceAll}
                onChange={(event) => range.setReplaceAll(event.target.checked)}
                disabled={isBusy}
                className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
              />
              <span>Reemplazar serie completa</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={onCancel}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={
                isBusy ||
                range.rangePreview === null ||
                range.selectedRangeRows.length === 0
              }
              onClick={() => {
                void range.handleApplyRange();
              }}
            >
              {range.isApplyPending
                ? "Integrando..."
                : `Integrar ${range.selectedRangeRows.length} ${range.selectedRangeRows.length === 1 ? "registro" : "registros"}`}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1 text-xs">
            <label
              htmlFor={batchSaveTickersId}
              className="inline-flex cursor-pointer items-center gap-2 font-medium text-ink-primary select-none"
            >
              <input
                id={batchSaveTickersId}
                type="checkbox"
                checked={batch.saveBatchTickers}
                onChange={(event) =>
                  batch.setSaveBatchTickers(event.target.checked)
                }
                disabled={isBusy}
                className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
              />
              <span>Guardar tickers modificados en las fichas</span>
            </label>
            <p className="text-ink-muted tabular-nums">
              {batch.selectedBatchRows.length}{" "}
              {batch.selectedBatchRows.length === 1
                ? "instrumento seleccionado"
                : "instrumentos seleccionados"}{" "}
              para integrar ({batch.selectedBatchAnalysisCount} en Análisis,{" "}
              {batch.selectedBatchWatchlistCount} en Watchlist)
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={onCancel}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isBusy || batch.selectedBatchRows.length === 0}
              onClick={() => {
                void batch.handleApplyMonthlyBatch();
              }}
            >
              {batch.isApplyPending
                ? "Integrando..."
                : `Integrar ${batch.selectedBatchRows.length} ${batch.selectedBatchRows.length === 1 ? "seleccionado" : "seleccionados"}`}
            </Button>
          </div>
        </>
      )}
    </DialogFooter>
  );
}

export interface YahooDialogResizeHandlesProps {
  readonly onStartResize: (
    direction: ResizeDirection,
    event: ReactPointerEvent<HTMLDivElement>,
  ) => void;
  readonly onResetSize: () => void;
}

export function YahooDialogResizeHandles({
  onStartResize,
  onResetSize,
}: YahooDialogResizeHandlesProps) {
  return (
    <>
      {EDGE_AND_CORNER_HANDLES.map((handle) => (
        <div
          key={handle.direction}
          aria-label={handle.label}
          onPointerDown={(event) => onStartResize(handle.direction, event)}
          onDoubleClick={onResetSize}
          className={handle.className}
        />
      ))}
      <div
        aria-label="Redimensionar ventana desde esquina inferior derecha"
        title="Arrastra para redimensionar (doble clic para restaurar tamaño)"
        onPointerDown={(event) => onStartResize("se", event)}
        onDoubleClick={onResetSize}
        className="absolute bottom-0 right-0 z-30 flex h-4 w-4 cursor-nwse-resize touch-none items-end justify-end p-0.5 text-ink-muted/60 transition-colors hover:text-ink-primary"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-2.5 w-2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <path d="M10 3L3 10" />
          <path d="M10 7L7 10" />
        </svg>
      </div>
    </>
  );
}
