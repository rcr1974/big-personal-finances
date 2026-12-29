import { toast } from "sonner";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { AddYearBatchDrawer } from "@/ui/components/domain/historical/AddYearBatchDrawer";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import { ManualReturnsDrawer } from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { CopyToAnalysisDialog } from "@/ui/features/watchlist/CopyToAnalysisDialog";
import type { WatchlistPageActionsController } from "@/ui/features/watchlist/useWatchlistPageActions";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";

export interface WatchlistDrawersHostProps {
  readonly actions: WatchlistPageActionsController;
  readonly allInstruments: readonly WatchlistInstrumentDto[];
  readonly availableTags: readonly string[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

export function WatchlistDrawersHost({
  actions,
  allInstruments,
  availableTags,
  catalogOptions,
}: WatchlistDrawersHostProps) {
  const { overlays } = actions;

  return (
    <>
      <WatchlistFormDrawer
        open={overlays.formDrawerOpen}
        onOpenChange={(nextOpen) => {
          overlays.setFormDrawerOpen(nextOpen);
          if (!nextOpen) {
            overlays.setEditingInstrument(null);
            overlays.setFormSubmitError(null);
          }
        }}
        instrument={overlays.editingInstrument}
        benchmarkOptions={actions.benchmarkOptions}
        availableTags={availableTags}
        catalogOptions={catalogOptions}
        onSubmit={actions.handleSubmitInstrument}
        isSubmitting={actions.isFormSubmitting}
        submitError={overlays.formSubmitError}
      />

      <ManualReturnsDrawer
        open={overlays.manualDrawerInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            overlays.setManualDrawerInstrument(null);
            overlays.setManualSubmitError(null);
          }
        }}
        instrument={overlays.manualDrawerInstrument}
        initialTab={overlays.manualDrawerTab}
        yearRows={actions.manualDrawerYearRows}
        isLoadingHistory={
          overlays.manualDrawerInstrument !== null &&
          actions.manualDetailQuery.isLoading &&
          actions.manualDetailQuery.data === undefined
        }
        historyError={actions.manualHistoryError}
        onRetryHistory={() => {
          void actions.manualDetailQuery.refetch();
        }}
        onSubmitAnnual={actions.handleSubmitManualAnnualReturns}
        onSubmitMonthly={actions.handleSubmitManualMonthlyReturns}
        isSubmitting={actions.isManualSubmitting}
        submitError={overlays.manualSubmitError}
      />

      <CsvImportDialog
        open={overlays.csvDialogOpen}
        onOpenChange={overlays.setCsvDialogOpen}
        instruments={actions.csvInstruments}
        defaultInstrumentId={overlays.csvDefaultInstrumentId}
        onPreviewCsv={(params) =>
          actions.previewCsvMutation.mutateAsync(params)
        }
        onApplyCsv={(params) => actions.importCsvMutation.mutateAsync(params)}
        onImported={(result) => {
          toast.success(
            `Importados ${result.importedCount} ${result.importedCount === 1 ? "registro" : "registros"} desde CSV.`,
          );
        }}
      />

      <YahooMarketDataDialog
        open={overlays.yahooDialogOpen}
        onOpenChange={overlays.setYahooDialogOpen}
        defaultScope="watchlist"
        defaultInstrumentId={overlays.yahooDefaultInstrumentId}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <CopyToAnalysisDialog
        open={overlays.copyDialogInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            overlays.setCopyDialogInstrument(null);
          }
        }}
        instrument={overlays.copyDialogInstrument}
      />

      <AddYearBatchDrawer
        open={overlays.batchDrawerOpen}
        onOpenChange={(nextOpen) => {
          overlays.setBatchDrawerOpen(nextOpen);
          if (!nextOpen) {
            overlays.setBatchSubmitError(null);
          }
        }}
        instruments={allInstruments}
        catalogOptions={catalogOptions}
        existingYears={actions.batchExistingYears}
        defaultYear={actions.defaultBatchYear}
        onSubmit={actions.handleSubmitBatchYear}
        isSubmitting={actions.isBatchSubmitting}
        submitError={overlays.batchSubmitError}
      />

      <ConfirmDialog
        open={overlays.deletingInstrument !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            overlays.setDeletingInstrument(null);
          }
        }}
        title="¿Eliminar instrumento de Watchlist?"
        description={
          overlays.deletingInstrument !== null
            ? `Se eliminará «${overlays.deletingInstrument.name}» junto con sus etiquetas, enlaces externos y todos sus históricos anuales y mensuales de la Watchlist. Esta acción no altera tu cartera ni tu análisis.`
            : ""
        }
        confirmLabel="Eliminar de Watchlist"
        variant="destructive"
        isLoading={actions.isDeletePending}
        onConfirm={actions.handleConfirmDeleteInstrument}
      />
    </>
  );
}
