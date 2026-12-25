import { CloudDownload } from "lucide-react";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import type { YahooRangeImportController } from "@/ui/components/domain/historical/yahoo-dialog/useYahooRangeImport";
import { YahooRangeFilterCard } from "@/ui/components/domain/historical/yahoo-dialog/YahooRangeFilterCard";
import { YahooRangePreviewTable } from "@/ui/components/domain/historical/yahoo-dialog/YahooRangePreviewTable";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface YahooRangeTabProps {
  readonly controller: YahooRangeImportController;
  readonly isBusy: boolean;
  readonly isCatalogLoading: boolean;
  readonly isResized: boolean;
}

export function YahooRangeTab({
  controller,
  isBusy,
  isCatalogLoading,
  isResized,
}: YahooRangeTabProps) {
  const hasNoInstruments =
    controller.rangeScopeEntries.length === 0 && !isCatalogLoading;

  return (
    <>
      <YahooRangeFilterCard
        controller={controller}
        isBusy={isBusy}
        isCatalogLoading={isCatalogLoading}
      />

      {controller.rangeApiError !== null && (
        <InlineBanner
          variant="error"
          title="Error al consultar Yahoo Finance"
          message={controller.rangeApiError}
          onRetry={() => {
            void controller.handlePreviewRange();
          }}
        />
      )}

      {controller.isPreviewPending ? (
        <div
          role="status"
          aria-label="Consultando serie histórica en Yahoo Finance"
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-5 w-72" />
            <Skeleton className="h-4 w-56" />
          </div>
          <TableSkeleton rows={5} columns={6} />
        </div>
      ) : controller.rangePreview !== null ? (
        <YahooRangePreviewTable
          preview={controller.rangePreview}
          selectedPeriods={controller.selectedRangePeriods}
          isBusy={isBusy}
          isResized={isResized}
          onToggleRow={controller.handleToggleRangeRow}
          onSelectOnlyNew={controller.handleRangeSelectOnlyNew}
          onSelectAll={controller.handleRangeSelectAll}
          onClearSelection={controller.handleRangeClearSelection}
        />
      ) : (
        <EmptyState
          icon={<CloudDownload className="h-5 w-5" />}
          title={
            hasNoInstruments
              ? "No hay instrumentos en este ámbito"
              : "Consulta una serie histórica para previsualizarla"
          }
          description={
            hasNoInstruments
              ? "Crea primero un instrumento en Análisis o Watchlist para poder importar datos desde Yahoo Finance."
              : "Indica el ticker de Yahoo Finance y el rango deseado, luego pulsa «Consultar Yahoo» para revisar conflictos antes de integrar."
          }
        />
      )}
    </>
  );
}
