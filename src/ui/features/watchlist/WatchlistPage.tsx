import { Bookmark, CloudDownload, Plus, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { HistoricalRangeToolbarRow } from "@/ui/components/domain/historical/HistoricalRangeToolbarRow";
import { Button } from "@/ui/components/ui/button";
import { useWatchlistComparisonData } from "@/ui/features/watchlist/useWatchlistComparisonData";
import { useWatchlistPageActions } from "@/ui/features/watchlist/useWatchlistPageActions";
import { WatchlistCatalogFiltersRow } from "@/ui/features/watchlist/WatchlistCatalogFiltersRow";
import { WatchlistDrawersHost } from "@/ui/features/watchlist/WatchlistDrawersHost";

export function WatchlistPage() {
  const navigate = useNavigate();
  const data = useWatchlistComparisonData();
  const actions = useWatchlistPageActions({
    allRows: data.allRows,
    allInstruments: data.allInstruments,
    availableMaxYear: data.comparisonQuery.data?.availableMaxYear,
  });

  const canImport =
    data.allInstruments.length > 0 || data.hasActiveCatalogFilters;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Watchlist de instrumentos
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Seguimiento histórico puro en EUR (acumulación) · Independiente de
            tu cartera
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={!canImport}
            onClick={() => actions.handleOpenCsvImport()}
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!canImport}
            onClick={() => actions.handleOpenYahooImport()}
          >
            <CloudDownload className="h-4 w-4" />
            Importar Yahoo
          </Button>
          <Button type="button" onClick={actions.handleOpenCreateInstrument}>
            <Plus className="h-4 w-4" />
            Nuevo instrumento
          </Button>
        </div>
      </header>

      <section
        aria-label="Filtros de la Watchlist"
        className="space-y-3 rounded-card border border-border bg-surface p-3 shadow-card"
      >
        <HistoricalRangeToolbarRow
          filters={data.filters}
          years={data.years}
          commonYearsCount={data.comparisonQuery.data?.commonYearsCount}
          rangeGroupAriaLabel="Rango temporal de Watchlist"
          customInputIdPrefix="watchlist-custom-"
          searchLabel="Buscar por nombre, ISIN, ticker o Morningstar"
          searchPlaceholder="Buscar por nombre, ISIN, ticker o Morningstar..."
          searchWidthClassName="w-72"
        />

        <WatchlistCatalogFiltersRow
          selectedType={data.selectedType}
          onSelectType={data.setSelectedType}
          availableTags={data.availableTags}
          selectedTag={data.selectedTag}
          onToggleTag={data.handleToggleTag}
          portfolioFilter={data.portfolioFilter}
          onSelectPortfolioFilter={data.setPortfolioFilter}
          hasAnyFilter={data.hasAnyFilter}
          onClearAllFilters={data.handleClearAllFilters}
        />
      </section>

      {data.pageError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la Watchlist"
          message={data.pageError}
          onRetry={() => {
            void data.comparisonQuery.refetch();
          }}
        />
      ) : data.isCatalogEmpty ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" />}
          title="Tu Watchlist está vacía"
          description="Añade fondos, ETFs, acciones o índices para comparar su histórico puro en EUR, guardar sus fichas externas y etiquetarlos."
          action={{
            label: "Nuevo instrumento",
            onClick: actions.handleOpenCreateInstrument,
          }}
        />
      ) : data.isFilteredEmpty ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" />}
          title="Sin instrumentos para los filtros aplicados"
          description="Prueba cambiando el tipo, la etiqueta o el filtro de Cartera, o limpia todos los filtros."
          action={{
            label: "Limpiar filtros",
            onClick: data.handleClearAllFilters,
          }}
        />
      ) : (
        <>
          {data.staleRefreshError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo actualizar la Watchlist"
              message={data.staleRefreshError}
              onRetry={() => {
                void data.comparisonQuery.refetch();
              }}
            />
          )}

          {data.onlyBenchmarkExists && (
            <InlineBanner
              variant="info"
              title="Referencia MSCI World lista en tu Watchlist"
              message="Añade candidatos de inversión (fondos, ETFs, acciones o índices) con su TER, etiquetas y enlaces para compararlos frente a la referencia."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={actions.handleOpenCreateInstrument}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo instrumento
                </Button>
              }
            />
          )}

          <AnnualComparisonBarChart
            years={data.years}
            rows={data.allRows}
            colorByInstrumentId={data.colorByInstrumentId}
            isLoading={data.isInitialLoading}
          />

          <AnnualComparisonLineChart
            years={data.years}
            rows={data.allRows}
            colorByInstrumentId={data.colorByInstrumentId}
            isLoading={data.isInitialLoading}
          />

          <ComparisonExcelTable
            years={data.years}
            rows={data.filteredTableRows}
            isLoading={data.isInitialLoading}
            title="Rentabilidades anuales por instrumento"
            subtitle="Haz clic en cualquier celda de año para editar · Clic en el nombre para ver la ficha completa y el detalle mensual"
            searchQuery={data.filters.searchQuery}
            hasActiveFilters={data.hasActiveCatalogFilters}
            emptyActionLabel={
              data.hasActiveCatalogFilters
                ? "Limpiar filtros"
                : "Limpiar búsqueda"
            }
            onClearSearch={data.handleClearAllFilters}
            getInstrumentDetailPath={(instrument) =>
              `/watchlist/${instrument.id}`
            }
            onAddYear={actions.handleOpenBatchDrawer}
            onSaveCell={actions.handleSaveCell}
            onDeleteCell={actions.handleDeleteCell}
            onViewDetail={(instrument) => {
              void navigate(`/watchlist/${instrument.id}`);
            }}
            viewDetailLabel="Ver ficha completa"
            onCopyToAnalysis={(instrument) => {
              actions.overlays.setCopyDialogInstrument(instrument);
            }}
            onEditAnnualReturns={(instrument) =>
              actions.handleOpenManualDrawer(instrument, "annual")
            }
            onEditMonthlyReturns={(instrument) =>
              actions.handleOpenManualDrawer(instrument, "monthly")
            }
            onImportCsv={(instrument) =>
              actions.handleOpenCsvImport(instrument)
            }
            onImportYahoo={(instrument) =>
              actions.handleOpenYahooImport(instrument)
            }
            onEditMetadata={actions.handleOpenEditInstrument}
            editMetadataLabel="Editar ficha"
            onDeleteInstrument={(instrument) => {
              actions.overlays.setDeletingInstrument(instrument);
            }}
            deleteLabel="Eliminar de Watchlist"
            onSelectTag={data.handleToggleTag}
          />
        </>
      )}

      <WatchlistDrawersHost
        actions={actions}
        allInstruments={data.allInstruments}
        availableTags={data.availableTags}
      />
    </div>
  );
}
