import { toast } from "sonner";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { AddYearBatchDrawer } from "@/ui/components/domain/historical/AddYearBatchDrawer";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import { ManualReturnsDrawer } from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { InstrumentFormDrawer } from "@/ui/features/analysis/InstrumentFormDrawer";
import type { AnalysisPageActionsController } from "@/ui/features/analysis/useAnalysisPageActions";

export interface AnalysisDrawersHostProps {
  readonly actions: AnalysisPageActionsController;
  readonly allInstruments: readonly AnalysisInstrumentDto[];
  readonly usedVehicleIds: readonly string[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

export function AnalysisDrawersHost({
  actions,
  allInstruments,
  usedVehicleIds,
  catalogOptions,
}: AnalysisDrawersHostProps) {
  const { overlays } = actions;

  return (
    <>
      <InstrumentFormDrawer
        open={overlays.instrumentDrawerOpen}
        onOpenChange={(nextOpen) => {
          overlays.setInstrumentDrawerOpen(nextOpen);
          if (!nextOpen) {
            overlays.setEditingInstrument(null);
            overlays.setInstrumentSubmitError(null);
          }
        }}
        instrument={overlays.editingInstrument}
        usedVehicleIds={usedVehicleIds}
        catalogOptions={catalogOptions}
        onSubmit={actions.handleSubmitInstrument}
        isSubmitting={actions.isFormSubmitting}
        submitError={overlays.instrumentSubmitError}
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
        instruments={allInstruments}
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
        defaultScope="analysis"
        defaultInstrumentId={overlays.yahooDefaultInstrumentId}
        onImported={(message) => {
          toast.success(message);
        }}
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
        title="¿Eliminar instrumento?"
        description={
          overlays.deletingInstrument !== null
            ? `Se eliminará «${overlays.deletingInstrument.name}» junto con todas sus rentabilidades históricas registradas. Esta acción no altera tu cartera ni tu patrimonio personal.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={actions.isDeletePending}
        onConfirm={actions.handleConfirmDeleteInstrument}
      />
    </>
  );
}
