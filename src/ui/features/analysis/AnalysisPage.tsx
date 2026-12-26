import {
  ChartNoAxesCombined,
  CloudDownload,
  Plus,
  Upload,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useInstrumentQuantitativeAnalytics } from "@/ui/api/quantitative-analytics.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { HistoricalRangeToolbarRow } from "@/ui/components/domain/historical/HistoricalRangeToolbarRow";
import { CorrelationRollingTabPanel } from "@/ui/components/domain/historical/quantitative/CorrelationRollingTabPanel";
import { HistoricalComparisonViewTabs } from "@/ui/components/domain/historical/quantitative/HistoricalComparisonViewTabs";
import { RiskBenchmarkTabPanel } from "@/ui/components/domain/historical/quantitative/RiskBenchmarkTabPanel";
import { useQuantitativeTabState } from "@/ui/components/domain/historical/quantitative/useQuantitativeTabState";
import { Button } from "@/ui/components/ui/button";
import { AnalysisDrawersHost } from "@/ui/features/analysis/AnalysisDrawersHost";
import { useAnalysisComparisonData } from "@/ui/features/analysis/useAnalysisComparisonData";
import {
  type AnalysisPageActionsController,
  useAnalysisPageActions,
} from "@/ui/features/analysis/useAnalysisPageActions";

function AnalysisAnnualContent({
  data,
  actions,
}: {
  readonly data: ReturnType<typeof useAnalysisComparisonData>;
  readonly actions: AnalysisPageActionsController;
}) {
  const navigate = useNavigate();

  return (
    <>
      {data.staleRefreshError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar el análisis de instrumentos"
          message={data.staleRefreshError}
          onRetry={() => {
            void data.comparisonQuery.refetch();
          }}
        />
      )}

      {data.onlyBenchmarkExists && (
        <InlineBanner
          variant="info"
          title="Referencia MSCI World lista para comparar"
          message="Añade tus fondos, ETFs, acciones o planes de pensiones para comparar su rentabilidad anual frente al índice de referencia."
          action={
            <Button
              type="button"
              size="sm"
              onClick={actions.handleOpenCreateInstrument}
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir instrumento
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
        searchQuery={data.filters.searchQuery}
        onClearSearch={() => data.filters.setSearchQuery("")}
        getInstrumentDetailPath={(instrument) => `/analysis/${instrument.id}`}
        onAddYear={actions.handleOpenBatchDrawer}
        onSaveCell={actions.handleSaveCell}
        onDeleteCell={actions.handleDeleteCell}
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
        onViewDetail={(instrument) => {
          void navigate(`/analysis/${instrument.id}`);
        }}
        onEditMetadata={actions.handleOpenEditInstrument}
        onDeleteInstrument={(instrument) => {
          actions.overlays.setDeletingInstrument(instrument);
        }}
      />
    </>
  );
}

export function AnalysisPage() {
  const data = useAnalysisComparisonData();
  const actions = useAnalysisPageActions({
    allRows: data.allRows,
    availableMaxYear: data.comparisonQuery.data?.availableMaxYear,
  });
  const quant = useQuantitativeTabState();

  const analyticsQuery = useInstrumentQuantitativeAnalytics(
    {
      fromYear: data.filters.rangeQueryParams.fromYear,
      toYear: data.filters.rangeQueryParams.toYear,
      benchmarkId: quant.selectedBenchmarkId,
      riskFreeRateBps: quant.riskFreeRateBps,
    },
    { enabled: quant.isQuantitativeTab },
  );

  const analyticsError = analyticsQuery.isError
    ? analyticsQuery.error instanceof Error
      ? analyticsQuery.error.message
      : "No se pudo cargar la analítica cuantitativa."
    : null;

  function openYahooByInstrumentId(instrumentId?: string) {
    const target =
      instrumentId !== undefined
        ? data.allInstruments.find((item) => item.id === instrumentId)
        : undefined;
    actions.handleOpenYahooImport(target);
  }

  function openCsvByInstrumentId(instrumentId?: string) {
    const target =
      instrumentId !== undefined
        ? data.allInstruments.find((item) => item.id === instrumentId)
        : undefined;
    actions.handleOpenCsvImport(target);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Análisis de instrumentos
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Históricos puros en EUR (acumulación) · No altera tu patrimonio
            personal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            disabled={data.allInstruments.length === 0}
            onClick={() => actions.handleOpenCsvImport()}
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={data.allInstruments.length === 0}
            onClick={() => actions.handleOpenYahooImport()}
          >
            <CloudDownload className="h-4 w-4" />
            Importar Yahoo
          </Button>
          <Button type="button" onClick={actions.handleOpenCreateInstrument}>
            <Plus className="h-4 w-4" />
            Añadir instrumento
          </Button>
        </div>
      </header>

      <section
        aria-label="Filtros del comparador"
        className="space-y-3 rounded-card border border-border bg-surface p-3 shadow-card"
      >
        <HistoricalRangeToolbarRow
          filters={data.filters}
          years={data.years}
          commonYearsCount={data.comparisonQuery.data?.commonYearsCount}
          rangeGroupAriaLabel="Rango temporal de análisis"
          customInputIdPrefix="custom-"
          searchLabel="Buscar instrumento por nombre o ISIN"
          searchPlaceholder="Buscar por nombre o ISIN..."
          searchWidthClassName="w-64"
          showCommonYearsToggle={!quant.isQuantitativeTab}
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
          title="No se pudo cargar el análisis de instrumentos"
          message={data.pageError}
          onRetry={() => {
            void data.comparisonQuery.refetch();
          }}
        />
      ) : data.isPageEmpty ? (
        <EmptyState
          icon={<ChartNoAxesCombined className="h-5 w-5" />}
          title="Aún no hay instrumentos para analizar"
          description="Añade fondos, ETFs, acciones o índices para comparar sus rentabilidades anuales puras en EUR."
          action={{
            label: "Añadir instrumento",
            onClick: actions.handleOpenCreateInstrument,
          }}
        />
      ) : quant.isRiskBenchmarkTab ? (
        <RiskBenchmarkTabPanel
          data={analyticsQuery.data}
          colorByInstrumentId={data.colorByInstrumentId}
          isLoading={
            analyticsQuery.isLoading && analyticsQuery.data === undefined
          }
          error={analyticsError}
          onRetry={() => {
            void analyticsQuery.refetch();
          }}
          selectedBenchmarkId={quant.selectedBenchmarkId}
          onChangeBenchmarkId={quant.setSelectedBenchmarkId}
          riskFreeRateBps={quant.riskFreeRateBps}
          onChangeRiskFreeRateBps={quant.setRiskFreeRateBps}
          searchQuery={data.filters.searchQuery}
          onClearSearch={() => data.filters.setSearchQuery("")}
          getInstrumentDetailPath={(id) => `/analysis/${id}`}
          onImportYahoo={openYahooByInstrumentId}
          onImportCsv={openCsvByInstrumentId}
        />
      ) : quant.isCorrelationRollingTab ? (
        <CorrelationRollingTabPanel
          data={analyticsQuery.data}
          colorByInstrumentId={data.colorByInstrumentId}
          isLoading={
            analyticsQuery.isLoading && analyticsQuery.data === undefined
          }
          error={analyticsError}
          onRetry={() => {
            void analyticsQuery.refetch();
          }}
          selectedBenchmarkId={quant.selectedBenchmarkId}
          onImportYahoo={() => openYahooByInstrumentId()}
        />
      ) : (
        <AnalysisAnnualContent data={data} actions={actions} />
      )}

      <AnalysisDrawersHost
        actions={actions}
        allInstruments={data.allInstruments}
        usedVehicleIds={data.usedVehicleIds}
      />
    </div>
  );
}
