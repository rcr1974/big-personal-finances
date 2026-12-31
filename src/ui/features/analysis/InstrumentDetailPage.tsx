import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CsvImportDialog } from "@/ui/components/domain/historical/CsvImportDialog";
import { HistoricalDetailNotFound } from "@/ui/components/domain/historical/HistoricalDetailPrimitives";
import { ManualReturnsDrawer } from "@/ui/components/domain/historical/ManualReturnsDrawer";
import { YahooMarketDataDialog } from "@/ui/components/domain/historical/YahooMarketDataDialog";
import { HistoricalDetailViewTabsShell } from "@/ui/components/domain/historical/quantitative/HistoricalDetailViewTabsShell";
import { InstrumentDetailHeader } from "@/ui/features/analysis/InstrumentDetailHeader";
import { InstrumentFormDrawer } from "@/ui/features/analysis/InstrumentFormDrawer";
import { useInstrumentDetailController } from "@/ui/features/analysis/useInstrumentDetailController";

type Controller = ReturnType<typeof useInstrumentDetailController>;

function InstrumentDetailDrawers({
  controller,
  catalogOptions,
}: {
  controller: Controller;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
}) {
  const { instrument } = controller;

  return (
    <>
      <ManualReturnsDrawer
        open={controller.manualDrawerOpen}
        onOpenChange={(nextOpen) => {
          controller.setManualDrawerOpen(nextOpen);
          if (!nextOpen) {
            controller.setManualSubmitError(null);
          }
        }}
        instrument={instrument}
        initialTab={controller.manualDrawerTab}
        initialYear={controller.manualDrawerYear}
        yearRows={controller.yearRows}
        onSubmitAnnual={controller.handleSubmitAnnual}
        onSubmitMonthly={controller.handleSubmitMonthly}
        isSubmitting={controller.isSavingManual}
        submitError={controller.manualSubmitError}
      />

      <CsvImportDialog
        open={controller.csvDialogOpen}
        onOpenChange={controller.setCsvDialogOpen}
        instruments={controller.csvInstruments}
        defaultInstrumentId={instrument?.id ?? null}
        onPreviewCsv={(params) =>
          controller.previewCsvMutation.mutateAsync(params)
        }
        onApplyCsv={(params) =>
          controller.importCsvMutation.mutateAsync(params)
        }
        onImported={(result) => {
          toast.success(
            `Importados ${result.importedCount} ${result.importedCount === 1 ? "registro" : "registros"} desde CSV.`,
          );
        }}
      />

      <YahooMarketDataDialog
        open={controller.yahooDialogOpen}
        onOpenChange={controller.setYahooDialogOpen}
        defaultScope="analysis"
        defaultInstrumentId={instrument?.id ?? null}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <InstrumentFormDrawer
        open={controller.metadataDrawerOpen}
        onOpenChange={(nextOpen) => {
          controller.setMetadataDrawerOpen(nextOpen);
          if (!nextOpen) {
            controller.setMetadataSubmitError(null);
          }
        }}
        instrument={instrument}
        usedVehicleIds={controller.usedVehicleIds}
        catalogOptions={catalogOptions}
        onSubmit={controller.handleSubmitMetadata}
        isSubmitting={controller.isUpdatingMetadata}
        submitError={controller.metadataSubmitError}
      />

      <ConfirmDialog
        open={controller.deleteConfirmOpen}
        onOpenChange={controller.setDeleteConfirmOpen}
        title="¿Eliminar instrumento?"
        description={
          instrument !== null
            ? `Se eliminará «${instrument.name}» junto con todos sus históricos anuales y mensuales. Esta acción no altera tu cartera ni tu patrimonio personal.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={controller.isDeleting}
        onConfirm={controller.handleConfirmDelete}
      />
    </>
  );
}

export function InstrumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const catalogQuery = useCatalogOptions();
  const controller = useInstrumentDetailController(id);
  const { detailQuery, detail } = controller;

  if (controller.isNotFoundError) {
    return (
      <HistoricalDetailNotFound
        backTo="/analysis"
        backLabel="Volver a Análisis"
        description="El instrumento de análisis que buscas no existe o ha sido eliminado."
      />
    );
  }

  const errorMessage =
    detailQuery.error instanceof Error
      ? detailQuery.error.message
      : "No se pudo conectar con el servidor local.";

  return (
    <section className="space-y-6">
      <nav aria-label="Ruta de navegación">
        <Link
          to="/analysis"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Análisis
        </Link>
      </nav>

      {detailQuery.isError && detail === undefined ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el detalle del instrumento"
          message={errorMessage}
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <>
          {detailQuery.isError && detail !== undefined && (
            <InlineBanner
              variant="error"
              title="No se pudo actualizar el detalle del instrumento"
              message={errorMessage}
              onRetry={() => {
                void detailQuery.refetch();
              }}
            />
          )}

          <InstrumentDetailHeader
            instrument={controller.instrument}
            catalogOptions={catalogQuery.data}
            isInitialLoading={controller.isInitialLoading}
            onEditAnnual={() => controller.openManualDrawer("annual")}
            onEditMonthly={() =>
              controller.openManualDrawer("monthly", controller.activeYear)
            }
            onImportCsv={() => controller.setCsvDialogOpen(true)}
            onImportYahoo={() => controller.setYahooDialogOpen(true)}
            onEditMetadata={() => {
              controller.setMetadataSubmitError(null);
              controller.setMetadataDrawerOpen(true);
            }}
            onRequestDelete={() => controller.setDeleteConfirmOpen(true)}
          />

          <HistoricalDetailViewTabsShell
            scope="analysis"
            instrumentId={id}
            isin={controller.instrument?.isinOrTicker}
            yahooTicker={controller.instrument?.yahooTicker}
            instrumentName={controller.instrument?.name}
            summary={detail?.summary}
            availableYears={controller.availableYears}
            selectedYear={controller.activeYear}
            selectedYearSeries={detail?.selectedYearSeries ?? []}
            yearRows={controller.yearRows}
            isHistoryLoading={controller.isInitialLoading}
            onSelectYear={(year) => controller.setSelectedYear(year)}
            onEditYear={(year) => controller.openManualDrawer("monthly", year)}
            onImportCsv={() => controller.setCsvDialogOpen(true)}
            onImportYahoo={() => controller.setYahooDialogOpen(true)}
            onEditTicker={
              controller.instrument !== null
                ? () => {
                    controller.setMetadataSubmitError(null);
                    controller.setMetadataDrawerOpen(true);
                  }
                : undefined
            }
          />
        </>
      )}

      <InstrumentDetailDrawers
        controller={controller}
        catalogOptions={catalogQuery.data}
      />
    </section>
  );
}
