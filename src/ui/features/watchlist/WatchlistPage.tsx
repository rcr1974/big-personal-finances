import { Bookmark, CloudDownload, Plus, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { useWatchlistQuantitativeAnalytics } from "@/ui/api/quantitative-analytics.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { HistoricalRangeToolbarRow } from "@/ui/components/domain/historical/HistoricalRangeToolbarRow";
import { HistoricalComparisonViewTabs } from "@/ui/components/domain/historical/quantitative/HistoricalComparisonViewTabs";
import { QuantitativeComparisonPanels } from "@/ui/components/domain/historical/quantitative/QuantitativeComparisonPanels";
import { useQuantitativeTabState } from "@/ui/components/domain/historical/quantitative/useQuantitativeTabState";
import { XRayOverlapTabPanel } from "@/ui/components/domain/historical/xray/XRayOverlapTabPanel";
import { Button } from "@/ui/components/ui/button";
import { useWatchlistComparisonData } from "@/ui/features/watchlist/useWatchlistComparisonData";
import {
  useWatchlistPageActions,
  type WatchlistPageActionsController,
} from "@/ui/features/watchlist/useWatchlistPageActions";
import { WatchlistCatalogFiltersRow } from "@/ui/features/watchlist/WatchlistCatalogFiltersRow";
import { WatchlistDrawersHost } from "@/ui/features/watchlist/WatchlistDrawersHost";

function WatchlistAnnualContent({
  data,
  actions,
  catalogOptions,
}: {
  readonly data: ReturnType<typeof useWatchlistComparisonData>;
  readonly actions: WatchlistPageActionsController;
  readonly catalogOptions: ListCatalogOptionsResponseDto | undefined;
}) {
  const navigate = useNavigate();

  return (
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
        catalogOptions={catalogOptions}
        isLoading={data.isInitialLoading}
        title="Rentabilidades anuales por instrumento"
        subtitle="Haz clic en cualquier celda de año para editar · Clic en el nombre para ver la ficha completa y el detalle mensual"
        searchQuery={data.filters.searchQuery}
        hasActiveFilters={data.hasActiveCatalogFilters}
        emptyActionLabel={
          data.hasActiveCatalogFilters ? "Limpiar filtros" : "Limpiar búsqueda"
        }
        onClearSearch={data.handleClearAllFilters}
        getInstrumentDetailPath={(instrument) => `/watchlist/${instrument.id}`}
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
        onImportCsv={(instrument) => actions.handleOpenCsvImport(instrument)}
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
  );
}

function WatchlistPageHeader({
  canImport,
  onImportCsv,
  onImportYahoo,
  onCreateInstrument,
}: {
  readonly canImport: boolean;
  readonly onImportCsv: () => void;
  readonly onImportYahoo: () => void;
  readonly onCreateInstrument: () => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Watchlist de instrumentos
          </h1>
          <SectionHelpLink sectionId="watchlist" />
        </div>
        <p className="text-[13px] text-ink-secondary">
          Seguimiento histórico puro en EUR (acumulación) · Independiente de tu
          cartera
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="secondary"
          disabled={!canImport}
          onClick={onImportCsv}
        >
          <Upload className="h-4 w-4" />
          Importar CSV
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={!canImport}
          onClick={onImportYahoo}
        >
          <CloudDownload className="h-4 w-4" />
          Importar Yahoo
        </Button>
        <Button type="button" onClick={onCreateInstrument}>
          <Plus className="h-4 w-4" />
          Nuevo instrumento
        </Button>
      </div>
    </header>
  );
}

export function WatchlistPage() {
  const catalogQuery = useCatalogOptions();
  const data = useWatchlistComparisonData();
  const actions = useWatchlistPageActions({
    allRows: data.allRows,
    allInstruments: data.allInstruments,
    availableMaxYear: data.comparisonQuery.data?.availableMaxYear,
  });
  const quant = useQuantitativeTabState();

  const analyticsQuery = useWatchlistQuantitativeAnalytics(
    {
      fromYear: data.filters.rangeQueryParams.fromYear,
      toYear: data.filters.rangeQueryParams.toYear,
      benchmarkId: quant.selectedBenchmarkId,
      riskFreeRateBps: quant.riskFreeRateBps,
      type: data.selectedType,
      tag: data.selectedTag,
      portfolioFilter: data.portfolioFilter,
    },
    { enabled: quant.isQuantitativeTab },
  );

  const canImport =
    data.allInstruments.length > 0 || data.hasActiveCatalogFilters;

  const findInstrumentById = (instrumentId?: string) =>
    instrumentId !== undefined
      ? data.allInstruments.find((item) => item.id === instrumentId)
      : undefined;

  return (
    <div className="space-y-6">
      <WatchlistPageHeader
        canImport={canImport}
        onImportCsv={() => actions.handleOpenCsvImport()}
        onImportYahoo={() => actions.handleOpenYahooImport()}
        onCreateInstrument={actions.handleOpenCreateInstrument}
      />

      <section
        aria-label="Filtros de la Watchlist"
        className="space-y-3 rounded-card border border-border bg-surface p-3 shadow-card"
      >
        {!quant.isXRayOverlapTab && (
          <HistoricalRangeToolbarRow
            filters={data.filters}
            years={data.years}
            commonYearsCount={data.comparisonQuery.data?.commonYearsCount}
            rangeGroupAriaLabel="Rango temporal de Watchlist"
            customInputIdPrefix="watchlist-custom-"
            searchLabel="Buscar por nombre, ISIN, ticker o Morningstar"
            searchPlaceholder="Buscar por nombre, ISIN, ticker o Morningstar..."
            searchWidthClassName="w-72"
            showCommonYearsToggle={!quant.isQuantitativeTab}
          />
        )}

        <WatchlistCatalogFiltersRow
          selectedType={data.selectedType}
          onSelectType={data.setSelectedType}
          catalogOptions={catalogQuery.data}
          availableTags={data.availableTags}
          selectedTag={data.selectedTag}
          onToggleTag={data.handleToggleTag}
          portfolioFilter={data.portfolioFilter}
          onSelectPortfolioFilter={data.setPortfolioFilter}
          hasAnyFilter={data.hasAnyFilter}
          onClearAllFilters={data.handleClearAllFilters}
        />

        <div className="border-t border-border/70 pt-2.5">
          <HistoricalComparisonViewTabs
            activeTab={quant.activeTab}
            onChangeTab={quant.setActiveTab}
          />
        </div>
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
      ) : quant.isXRayOverlapTab ? (
        <XRayOverlapTabPanel
          scope="watchlist"
          instruments={data.allInstruments}
        />
      ) : quant.isQuantitativeTab ? (
        <QuantitativeComparisonPanels
          tabState={quant}
          data={analyticsQuery.data}
          isLoading={analyticsQuery.isLoading}
          isError={analyticsQuery.isError}
          error={analyticsQuery.error}
          fallbackErrorMessage="No se pudo cargar la analítica cuantitativa de Watchlist."
          onRetry={() => {
            void analyticsQuery.refetch();
          }}
          colorByInstrumentId={data.colorByInstrumentId}
          searchQuery={data.filters.searchQuery}
          onClearSearch={data.handleClearAllFilters}
          getInstrumentDetailPath={(id) => `/watchlist/${id}`}
          onImportYahoo={(id) =>
            actions.handleOpenYahooImport(findInstrumentById(id))
          }
          onImportCsv={(id) =>
            actions.handleOpenCsvImport(findInstrumentById(id))
          }
        />
      ) : (
        <WatchlistAnnualContent
          data={data}
          actions={actions}
          catalogOptions={catalogQuery.data}
        />
      )}

      <WatchlistDrawersHost
        actions={actions}
        allInstruments={data.allInstruments}
        availableTags={data.availableTags}
        catalogOptions={catalogQuery.data}
      />
    </div>
  );
}
