import { useState } from "react";
import type {
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import { DEFAULT_RISK_FREE_RATE_BPS } from "@/shared/contracts/quantitative-analytics.contract";
import {
  useInstrumentDetailAnalytics,
  useWatchlistDetailAnalytics,
} from "@/ui/api/quantitative-analytics.api";
import {
  HistoricalDetailKpiGrid,
  type HistoricalDetailSummaryLike,
} from "@/ui/components/domain/historical/HistoricalDetailPrimitives";
import { MonthlyMatrixTable } from "@/ui/components/domain/historical/MonthlyMatrixTable";
import { MonthlyYearChart } from "@/ui/components/domain/historical/MonthlyYearChart";
import { InstrumentDividendsTabPanel } from "@/ui/components/domain/historical/dividends/InstrumentDividendsTabPanel";
import { DetailQuantitativeControls } from "@/ui/components/domain/historical/quantitative/DetailQuantitativeControls";
import { InstrumentQuantitativeDetailView } from "@/ui/components/domain/historical/quantitative/InstrumentQuantitativeDetailView";
import { InstrumentXRayTabPanel } from "@/ui/components/domain/historical/xray/InstrumentXRayTabPanel";
import { cn } from "@/ui/lib/utils";

type DetailViewTab = "history" | "quantitative" | "xray" | "dividends";

const DETAIL_TABS: readonly { readonly id: DetailViewTab; readonly label: string }[] = [
  { id: "history", label: "Histórico y matriz mensual" },
  { id: "quantitative", label: "Análisis cuantitativo" },
  { id: "xray", label: "Radiografía (X-Ray)" },
  { id: "dividends", label: "Dividendos y splits" },
];

export interface HistoricalDetailViewTabsShellProps {
  readonly scope: "analysis" | "watchlist";
  readonly instrumentId: string | undefined;
  readonly isin?: string | null | undefined;
  readonly summary: HistoricalDetailSummaryLike | undefined;
  readonly availableYears: readonly number[];
  readonly selectedYear: number | null;
  readonly selectedYearSeries: readonly MonthlyCellDto[];
  readonly yearRows: readonly InstrumentDetailYearRowDto[];
  readonly isHistoryLoading: boolean;
  readonly onSelectYear: (year: number) => void;
  readonly onEditYear: (year: number) => void;
  readonly onImportCsv: () => void;
  readonly onImportYahoo: () => void;
}

export function HistoricalDetailViewTabsShell({
  scope,
  instrumentId,
  isin,
  summary,
  availableYears,
  selectedYear,
  selectedYearSeries,
  yearRows,
  isHistoryLoading,
  onSelectYear,
  onEditYear,
  onImportCsv,
  onImportYahoo,
}: HistoricalDetailViewTabsShellProps) {
  const [activeTab, setActiveTab] = useState<DetailViewTab>("history");
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState<string | undefined>(undefined);
  const [riskFreeRateBps, setRiskFreeRateBps] = useState<number>(DEFAULT_RISK_FREE_RATE_BPS);

  const isQuantitativeTab = activeTab === "quantitative";
  const queryParams = { benchmarkId: selectedBenchmarkId, riskFreeRateBps };

  const analysisQuery = useInstrumentDetailAnalytics(instrumentId, queryParams, {
    enabled: scope === "analysis" && isQuantitativeTab,
  });
  const watchlistQuery = useWatchlistDetailAnalytics(instrumentId, queryParams, {
    enabled: scope === "watchlist" && isQuantitativeTab,
  });
  const activeQuery = scope === "analysis" ? analysisQuery : watchlistQuery;

  const quantError = activeQuery.isError
    ? activeQuery.error instanceof Error
      ? activeQuery.error.message
      : "No se pudo cargar el análisis cuantitativo."
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2.5 shadow-card">
        <div
          role="tablist"
          aria-label="Vistas del detalle de instrumento"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {DETAIL_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                activeTab === tab.id
                  ? "bg-brand-soft font-semibold text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isQuantitativeTab && (
          <DetailQuantitativeControls
            benchmarkOptions={activeQuery.data?.benchmarkOptions ?? []}
            activeBenchmarkId={selectedBenchmarkId ?? activeQuery.data?.benchmarkInstrumentId ?? null}
            onChangeBenchmarkId={setSelectedBenchmarkId}
            riskFreeRateBps={riskFreeRateBps}
            onChangeRiskFreeRateBps={setRiskFreeRateBps}
            isLoading={activeQuery.isLoading && activeQuery.data === undefined}
          />
        )}
      </div>

      {activeTab === "quantitative" ? (
        <InstrumentQuantitativeDetailView
          data={activeQuery.data}
          isLoading={activeQuery.isLoading && activeQuery.data === undefined}
          error={quantError}
          onRetry={() => {
            void activeQuery.refetch();
          }}
          onImportYahoo={onImportYahoo}
          onImportCsv={onImportCsv}
        />
      ) : activeTab === "xray" ? (
        <InstrumentXRayTabPanel
          scope={scope}
          instrumentId={instrumentId}
          isin={isin}
        />
      ) : activeTab === "dividends" ? (
        <InstrumentDividendsTabPanel
          scope={scope}
          instrumentId={instrumentId}
          isin={isin}
        />
      ) : (
        <>
          <HistoricalDetailKpiGrid summary={summary} isLoading={isHistoryLoading} />
          <MonthlyYearChart
            availableYears={availableYears}
            selectedYear={selectedYear}
            series={selectedYearSeries}
            isLoading={isHistoryLoading}
            onSelectYear={onSelectYear}
            onImportCsv={onImportCsv}
          />
          <MonthlyMatrixTable
            yearRows={yearRows}
            isLoading={isHistoryLoading}
            onEditYear={onEditYear}
            onImportCsv={onImportCsv}
          />
        </>
      )}
    </div>
  );
}
