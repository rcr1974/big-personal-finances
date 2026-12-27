import { AlertTriangle, CloudDownload } from "lucide-react";
import { formatYearMonthLong } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import type { YahooMonthlyBatchController } from "@/ui/components/domain/historical/yahoo-dialog/useYahooMonthlyBatch";
import { YahooMonthlyBatchTable } from "@/ui/components/domain/historical/yahoo-dialog/YahooMonthlyBatchTable";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface YahooMonthlyBatchTabProps {
  readonly controller: YahooMonthlyBatchController;
  readonly allCount: number;
  readonly analysisCount: number;
  readonly watchlistCount: number;
  readonly isBusy: boolean;
  readonly isCatalogLoading: boolean;
  readonly isResized: boolean;
}

export function YahooMonthlyBatchTab({
  controller,
  allCount,
  analysisCount,
  watchlistCount,
  isBusy,
  isCatalogLoading,
  isResized,
}: YahooMonthlyBatchTabProps) {
  const scopeOptions = [
    { value: "all", label: `Todos (${allCount})` },
    { value: "analysis", label: `Análisis (${analysisCount})` },
    { value: "watchlist", label: `Watchlist (${watchlistCount})` },
  ] as const;

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-subtle/40 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <MonthNavigator
            value={controller.batchMonth}
            onChange={controller.handleBatchMonthChange}
            disabled={isBusy}
          />

          <div
            role="group"
            aria-label="Filtrar lote por ámbito"
            className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface p-0.5"
          >
            {scopeOptions.map((option) => {
              const active = controller.batchScopeFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  disabled={isBusy}
                  onClick={() => controller.setBatchScopeFilter(option.value)}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium tabular-nums transition-colors duration-150",
                    active
                      ? "bg-brand-soft text-brand"
                      : "text-ink-secondary hover:text-ink-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <Button
          type="button"
          disabled={isBusy || controller.visibleEntriesWithTicker.length === 0}
          onClick={() => {
            void controller.handlePreviewMonthlyBatch();
          }}
        >
          <CloudDownload className="h-4 w-4" />
          {controller.isPreviewPending
            ? "Consultando mes..."
            : `Consultar mes (${controller.visibleEntriesWithTicker.length} con ticker)`}
        </Button>
      </div>

      {controller.batchValidationError !== null && (
        <InlineBanner
          variant="error"
          message={controller.batchValidationError}
        />
      )}

      {controller.batchApiError !== null && (
        <InlineBanner
          variant="error"
          title="Error al consultar el lote mensual"
          message={controller.batchApiError}
          onRetry={() => {
            void controller.handlePreviewMonthlyBatch();
          }}
        />
      )}

      {controller.visibleBatchNonEurCount > 0 && (
        <div
          role="status"
          className="flex shrink-0 items-start gap-2.5 rounded-control border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
          />
          <p>
            {controller.visibleBatchNonEurCount}{" "}
            {controller.visibleBatchNonEurCount === 1
              ? "instrumento devuelve"
              : "instrumentos devuelven"}{" "}
            cotización en divisa distinta de EUR. FinTrack trabaja en EUR y no
            convierte divisas automáticamente; revisa{" "}
            {controller.visibleBatchNonEurCount === 1
              ? "esa fila"
              : "esas filas"}{" "}
            antes de{" "}
            {controller.visibleBatchNonEurCount === 1
              ? "integrarla"
              : "integrarlas"}
            .
          </p>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-secondary">
          {formatYearMonthLong(controller.batchMonth)} · Último día hábil con
          registro por instrumento
        </span>

        <div className="flex items-center gap-3 font-medium">
          <button
            type="button"
            disabled={isBusy || !controller.hasBatchPreview}
            onClick={controller.handleBatchSelectOnlyNew}
            className="cursor-pointer text-action hover:underline disabled:opacity-40"
          >
            Solo nuevos
          </button>
          <button
            type="button"
            disabled={isBusy || !controller.hasBatchPreview}
            onClick={controller.handleBatchSelectAll}
            className="cursor-pointer text-action hover:underline disabled:opacity-40"
          >
            Marcar todos
          </button>
          <button
            type="button"
            disabled={isBusy || !controller.hasBatchPreview}
            onClick={controller.handleBatchClearSelection}
            className="cursor-pointer text-ink-secondary hover:text-ink-primary hover:underline disabled:opacity-40"
          >
            Desmarcar
          </button>
        </div>
      </div>

      {isCatalogLoading || controller.isPreviewPending ? (
        <div
          role="status"
          aria-label="Consultando cierres mensuales en Yahoo Finance"
        >
          <TableSkeleton rows={5} columns={8} />
        </div>
      ) : controller.visibleBatchEntries.length === 0 ? (
        <EmptyState
          icon={<CloudDownload className="h-5 w-5" />}
          title="No hay instrumentos disponibles en este ámbito"
          description="Añade instrumentos en Análisis o Watchlist para poder consultarlos en lote."
        />
      ) : (
        <YahooMonthlyBatchTable
          entries={controller.visibleBatchEntries}
          tickersByKey={controller.batchTickersByKey}
          rowsByKey={controller.batchRowsByKey}
          selectedKeys={controller.selectedBatchKeys}
          invalidKeys={controller.batchInvalidKeys}
          isBusy={isBusy}
          isResized={isResized}
          onToggleRow={controller.handleToggleBatchRow}
          onTickerChange={controller.handleBatchTickerChange}
        />
      )}
    </>
  );
}
