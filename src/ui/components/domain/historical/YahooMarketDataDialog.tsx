import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import { useAnalysisInstruments } from "@/ui/api/instruments.api";
import { useWatchlistInstruments } from "@/ui/api/watchlist.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { getInstrumentIdentifierText } from "@/ui/components/domain/historical/historical-utils";
import { useResizableDialog } from "@/ui/components/domain/historical/yahoo-dialog/useResizableDialog";
import { useYahooMonthlyBatch } from "@/ui/components/domain/historical/yahoo-dialog/useYahooMonthlyBatch";
import { useYahooRangeImport } from "@/ui/components/domain/historical/yahoo-dialog/useYahooRangeImport";
import {
  type CatalogEntry,
  getCurrentYearMonthLocal,
  resolveCatalogErrorMessage,
  type YahooMarketDataTab,
} from "@/ui/components/domain/historical/yahoo-dialog/yahoo-dialog.helpers";
import {
  YahooDialogFooter,
  YahooDialogResizeHandles,
} from "@/ui/components/domain/historical/yahoo-dialog/YahooDialogChrome";
import { YahooMonthlyBatchTab } from "@/ui/components/domain/historical/yahoo-dialog/YahooMonthlyBatchTab";
import { YahooRangeTab } from "@/ui/components/domain/historical/yahoo-dialog/YahooRangeTab";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { cn } from "@/ui/lib/utils";

export type { YahooMarketDataTab };

export interface YahooMarketDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultScope?: MarketDataScope;
  defaultInstrumentId?: string | null;
  defaultTab?: YahooMarketDataTab;
  onImported?: (summaryMessage: string) => void;
}

export function YahooMarketDataDialog({
  open,
  onOpenChange,
  defaultScope = "analysis",
  defaultInstrumentId = null,
  defaultTab = "range",
  onImported,
}: YahooMarketDataDialogProps) {
  const wasOpenRef = useRef(false);
  const [activeTab, setActiveTab] = useState<YahooMarketDataTab>(defaultTab);
  const { dialogContentRef, modalSize, resetModalSize, handleStartResize } =
    useResizableDialog();

  const currentYm = useMemo(() => getCurrentYearMonthLocal(), []);
  const currentYear = useMemo(
    () => Number.parseInt(currentYm.slice(0, 4), 10),
    [currentYm],
  );

  const analysisQuery = useAnalysisInstruments({ enabled: open });
  const watchlistQuery = useWatchlistInstruments({ enabled: open });

  const analysisEntries = useMemo<CatalogEntry[]>(
    () =>
      (analysisQuery.data?.instruments ?? []).map((inst) => ({
        key: `analysis::${inst.id}`,
        scope: "analysis",
        id: inst.id,
        name: inst.name,
        isin: getInstrumentIdentifierText(inst),
        yahooTicker: inst.yahooTicker,
        isBenchmark: inst.isBenchmark,
      })),
    [analysisQuery.data?.instruments],
  );

  const watchlistEntries = useMemo<CatalogEntry[]>(
    () =>
      (watchlistQuery.data?.instruments ?? []).map((inst) => ({
        key: `watchlist::${inst.id}`,
        scope: "watchlist",
        id: inst.id,
        name: inst.name,
        isin: getInstrumentIdentifierText(inst),
        yahooTicker: inst.yahooTicker,
        isBenchmark: inst.isBenchmark,
      })),
    [watchlistQuery.data?.instruments],
  );

  const allCatalogEntries = useMemo<CatalogEntry[]>(
    () => [...analysisEntries, ...watchlistEntries],
    [analysisEntries, watchlistEntries],
  );

  const handleClose = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  const range = useYahooRangeImport({
    open,
    defaultScope,
    defaultInstrumentId,
    currentYm,
    currentYear,
    analysisEntries,
    watchlistEntries,
    onImported,
    onClose: handleClose,
  });

  const batch = useYahooMonthlyBatch({
    open,
    currentYm,
    analysisEntries,
    watchlistEntries,
    allCatalogEntries,
    onImported,
    onClose: handleClose,
  });

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    resetModalSize();
    setActiveTab(defaultTab);
  }, [open, defaultTab, resetModalSize]);

  const isBusy = range.isRangeBusy || batch.isBatchBusy;
  const isCatalogLoading =
    (analysisQuery.isLoading && analysisQuery.data === undefined) ||
    (watchlistQuery.isLoading && watchlistQuery.data === undefined);
  const catalogError = resolveCatalogErrorMessage({
    analysisIsError: analysisQuery.isError,
    analysisError: analysisQuery.error,
    watchlistIsError: watchlistQuery.isError,
    watchlistError: watchlistQuery.error,
  });

  const dialogStyle =
    modalSize !== null
      ? {
          width: `${modalSize.width}px`,
          height: `${modalSize.height}px`,
          maxWidth: "calc(100vw - 2rem)",
          maxHeight: "calc(100vh - 2rem)",
        }
      : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isBusy && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        ref={dialogContentRef}
        style={dialogStyle}
        className="flex max-h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="space-y-3 border-b border-border px-6 py-5">
          <div className="space-y-1">
            <DialogTitle>Importar datos desde Yahoo Finance</DialogTitle>
            <DialogDescription>
              {activeTab === "range"
                ? "Consulta series históricas puras para instrumentos de Análisis y Watchlist. No afecta a tu patrimonio ni a tus valoraciones."
                : "Actualiza en un solo paso el cierre del último día hábil del mes para tus instrumentos de Análisis y Watchlist."}
            </DialogDescription>
          </div>

          <div
            role="tablist"
            aria-label="Modo de importación desde Yahoo Finance"
            className="inline-flex w-fit items-center gap-1 rounded-control border border-border bg-surface-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "range"}
              disabled={isBusy}
              onClick={() => setActiveTab("range")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === "range"
                  ? "bg-brand-soft text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              Histórico por rango
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "monthly_batch"}
              disabled={isBusy}
              onClick={() => setActiveTab("monthly_batch")}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === "monthly_batch"
                  ? "bg-brand-soft text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              Actualización mensual (lote)
            </button>
          </div>
        </DialogHeader>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-6 py-5",
            modalSize !== null ? "flex flex-col gap-4" : "space-y-4",
          )}
        >
          {catalogError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo cargar el catálogo de instrumentos"
              message={catalogError}
              onRetry={() => {
                void Promise.all([
                  analysisQuery.refetch(),
                  watchlistQuery.refetch(),
                ]);
              }}
            />
          )}

          {activeTab === "range" ? (
            <YahooRangeTab
              controller={range}
              isBusy={isBusy}
              isCatalogLoading={isCatalogLoading}
              isResized={modalSize !== null}
            />
          ) : (
            <YahooMonthlyBatchTab
              controller={batch}
              allCount={allCatalogEntries.length}
              analysisCount={analysisEntries.length}
              watchlistCount={watchlistEntries.length}
              isBusy={isBusy}
              isCatalogLoading={isCatalogLoading}
              isResized={modalSize !== null}
            />
          )}
        </div>

        <YahooDialogFooter
          activeTab={activeTab}
          range={range}
          batch={batch}
          isBusy={isBusy}
          onCancel={handleClose}
        />

        <YahooDialogResizeHandles
          onStartResize={handleStartResize}
          onResetSize={resetModalSize}
        />
      </DialogContent>
    </Dialog>
  );
}
