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
import { CopyToAnalysisDialog } from "@/ui/features/watchlist/CopyToAnalysisDialog";
import { useWatchlistDetailController } from "@/ui/features/watchlist/useWatchlistDetailController";
import { WatchlistDetailHeader } from "@/ui/features/watchlist/WatchlistDetailHeader";
import { WatchlistDossierCard } from "@/ui/features/watchlist/WatchlistDossierCard";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";
import { WatchlistYahooProfileDialog } from "@/ui/features/watchlist/yahoo-profile/WatchlistYahooProfileDialog";

type Controller = ReturnType<typeof useWatchlistDetailController>;

function WatchlistDetailDrawers({
  controller,
  catalogOptions,
}: {
  controller: Controller;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
}) {
  const { instrument } = controller;

  return (
    <>
      <CopyToAnalysisDialog
        open={controller.copyDialogOpen}
        onOpenChange={controller.setCopyDialogOpen}
        instrument={instrument}
      />

      <WatchlistFormDrawer
        open={controller.formDrawerOpen}
        onOpenChange={(nextOpen) => {
          controller.setFormDrawerOpen(nextOpen);
          if (!nextOpen) {
            controller.setFormSubmitError(null);
          }
        }}
        instrument={instrument}
        benchmarkOptions={controller.benchmarkOptions}
        availableTags={controller.availableTags}
        catalogOptions={catalogOptions}
        onSubmit={controller.handleSubmitForm}
        isSubmitting={controller.isUpdatingForm}
        submitError={controller.formSubmitError}
      />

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
        defaultScope="watchlist"
        defaultInstrumentId={instrument?.id ?? null}
        onImported={(message) => {
          toast.success(message);
        }}
      />

      <WatchlistYahooProfileDialog
        open={controller.yahooProfileDialogOpen}
        onOpenChange={controller.setYahooProfileDialogOpen}
        yahooTicker={instrument?.yahooTicker ?? ""}
        instrumentName={instrument?.name ?? ""}
        instrumentId={instrument?.id}
        onApplySelected={controller.handleApplyYahooProfile}
      />

      <ConfirmDialog
        open={controller.deleteConfirmOpen}
        onOpenChange={controller.setDeleteConfirmOpen}
        title="¿Eliminar instrumento de Watchlist?"
        description={
          instrument !== null
            ? `Se eliminará «${instrument.name}» junto con sus etiquetas, enlaces externos y todos sus históricos anuales y mensuales de la Watchlist. Esta acción no altera tu cartera ni tu análisis.`
            : ""
        }
        confirmLabel="Eliminar de Watchlist"
        variant="destructive"
        isLoading={controller.isDeleting}
        onConfirm={controller.handleConfirmDelete}
      />
    </>
  );
}

export function WatchlistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const catalogQuery = useCatalogOptions();
  const controller = useWatchlistDetailController(id);
  const { detailQuery, detail } = controller;

  if (controller.isNotFoundError) {
    return (
      <HistoricalDetailNotFound
        backTo="/watchlist"
        backLabel="Volver a Watchlist"
        description="El instrumento de Watchlist que buscas no existe o ha sido eliminado."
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
          to="/watchlist"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Watchlist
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

          <WatchlistDetailHeader
            instrument={controller.instrument}
            catalogOptions={catalogQuery.data}
            isInitialLoading={controller.isInitialLoading}
            canCopyToAnalysis={controller.canCopyToAnalysis}
            onCopyToAnalysis={() => controller.setCopyDialogOpen(true)}
            onEnrichFromYahoo={() => controller.setYahooProfileDialogOpen(true)}
            onEditForm={() => {
              controller.setFormSubmitError(null);
              controller.setFormDrawerOpen(true);
            }}
            onEditHistory={() =>
              controller.openManualDrawer("monthly", controller.activeYear)
            }
            onImportCsv={() => controller.setCsvDialogOpen(true)}
            onImportYahoo={() => controller.setYahooDialogOpen(true)}
            onRequestDelete={() => controller.setDeleteConfirmOpen(true)}
          />

          <WatchlistDossierCard
            instrument={controller.instrument}
            isLoading={controller.isInitialLoading}
          />

          <HistoricalDetailViewTabsShell
            scope="watchlist"
            instrumentId={id}
            isin={controller.instrument?.isin}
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
                    controller.setFormSubmitError(null);
                    controller.setFormDrawerOpen(true);
                  }
                : undefined
            }
          />
        </>
      )}

      <WatchlistDetailDrawers
        controller={controller}
        catalogOptions={catalogQuery.data}
      />
    </section>
  );
}
