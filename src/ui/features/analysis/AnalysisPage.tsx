import { ChartNoAxesCombined, CloudDownload, Plus, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { AnnualComparisonBarChart } from "@/ui/components/domain/historical/AnnualComparisonBarChart";
import { AnnualComparisonLineChart } from "@/ui/components/domain/historical/AnnualComparisonLineChart";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";
import { HistoricalRangeToolbarRow } from "@/ui/components/domain/historical/HistoricalRangeToolbarRow";
import { Button } from "@/ui/components/ui/button";
import { AnalysisDrawersHost } from "@/ui/features/analysis/AnalysisDrawersHost";
import { useAnalysisComparisonData } from "@/ui/features/analysis/useAnalysisComparisonData";
import { useAnalysisPageActions } from "@/ui/features/analysis/useAnalysisPageActions";

export function AnalysisPage() {
  const navigate = useNavigate();
  const data = useAnalysisComparisonData();
  const actions = useAnalysisPageActions({
    allRows: data.allRows,
    availableMaxYear: data.comparisonQuery.data?.availableMaxYear,
  });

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
        className="rounded-card border border-border bg-surface p-3 shadow-card"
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
        />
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
      ) : (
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
            getInstrumentDetailPath={(instrument) =>
              `/analysis/${instrument.id}`
            }
            onAddYear={actions.handleOpenBatchDrawer}
            onSaveCell={actions.handleSaveCell}
            onDeleteCell={actions.handleDeleteCell}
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
            onViewDetail={(instrument) => {
              void navigate(`/analysis/${instrument.id}`);
            }}
            onEditMetadata={actions.handleOpenEditInstrument}
            onDeleteInstrument={(instrument) => {
              actions.overlays.setDeletingInstrument(instrument);
            }}
          />
        </>
      )}

      <AnalysisDrawersHost
        actions={actions}
        allInstruments={data.allInstruments}
        usedVehicleIds={data.usedVehicleIds}
      />
    </div>
  );
}
