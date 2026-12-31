import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type {
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import {
  DEFAULT_RISK_FREE_RATE_BPS,
  type QuantitativeDetailAnalyticsResponseDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { useIsMarketFundSheetSyncing } from "@/ui/api/market-fund-sheet.api";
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
import { MarketFundSheetView } from "@/ui/components/domain/market-sheet/MarketFundSheetView";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

type DetailViewTab =
  | "history"
  | "quantitative"
  | "xray"
  | "dividends"
  | "market_sheet";

const DETAIL_TABS: readonly { readonly id: DetailViewTab; readonly label: string }[] = [
  { id: "history", label: "Histórico y matriz mensual" },
  { id: "quantitative", label: "Análisis cuantitativo" },
  { id: "xray", label: "Radiografía (X-Ray)" },
  { id: "dividends", label: "Dividendos y splits" },
  { id: "market_sheet", label: "Ficha de mercado" },
];

const MARKET_SHEET_HIDDEN_BLOCKS = { monthlyHistory: true } as const;

export interface HistoricalDetailViewTabsShellProps {
  readonly scope: "analysis" | "watchlist";
  readonly instrumentId: string | undefined;
  readonly isin?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly instrumentName?: string | null | undefined;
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
  readonly onEditTicker?: (() => void) | undefined;
}

interface ActiveTabPanelProps extends HistoricalDetailViewTabsShellProps {
  readonly activeTab: DetailViewTab;
  readonly quantData: QuantitativeDetailAnalyticsResponseDto | undefined;
  readonly isQuantLoading: boolean;
  readonly quantError: string | null;
  readonly onRetryQuant: () => void;
}

function HistoricalDetailActiveTabPanel({
  activeTab,
  scope,
  instrumentId,
  isin,
  yahooTicker,
  instrumentName,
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
  onEditTicker,
  quantData,
  isQuantLoading,
  quantError,
  onRetryQuant,
}: ActiveTabPanelProps) {
  if (activeTab === "quantitative") {
    return (
      <InstrumentQuantitativeDetailView
        data={quantData}
        isLoading={isQuantLoading}
        error={quantError}
        onRetry={onRetryQuant}
        onImportYahoo={onImportYahoo}
        onImportCsv={onImportCsv}
      />
    );
  }

  if (activeTab === "xray") {
    return (
      <InstrumentXRayTabPanel
        scope={scope}
        instrumentId={instrumentId}
        isin={isin}
      />
    );
  }

  if (activeTab === "dividends") {
    return (
      <InstrumentDividendsTabPanel
        scope={scope}
        instrumentId={instrumentId}
        isin={isin}
      />
    );
  }

  if (activeTab === "market_sheet") {
    return (
      <MarketFundSheetView
        yahooTicker={yahooTicker ?? null}
        scope={scope}
        targetId={instrumentId ?? ""}
        instrumentName={instrumentName}
        hiddenBlocks={MARKET_SHEET_HIDDEN_BLOCKS}
        onEditTicker={onEditTicker}
      />
    );
  }

  return (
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
  );
}

export function HistoricalDetailViewTabsShell(
  props: HistoricalDetailViewTabsShellProps,
) {
  const { scope, instrumentId, yahooTicker } = props;
  const [activeTab, setActiveTab] = useState<DetailViewTab>("history");
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState<
    string | undefined
  >(undefined);
  const [riskFreeRateBps, setRiskFreeRateBps] = useState<number>(
    DEFAULT_RISK_FREE_RATE_BPS,
  );

  const isQuantitativeTab = activeTab === "quantitative";
  const isSheetSyncing = useIsMarketFundSheetSyncing(yahooTicker);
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

        <div className="flex flex-wrap items-center gap-2">
          {isSheetSyncing && (
            <Badge variant="brand" className="gap-1.5">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Sincronizando ficha desde Yahoo Finance…
            </Badge>
          )}

          {isQuantitativeTab && (
            <DetailQuantitativeControls
              benchmarkOptions={activeQuery.data?.benchmarkOptions ?? []}
              activeBenchmarkId={
                selectedBenchmarkId ?? activeQuery.data?.benchmarkInstrumentId ?? null
              }
              onChangeBenchmarkId={setSelectedBenchmarkId}
              riskFreeRateBps={riskFreeRateBps}
              onChangeRiskFreeRateBps={setRiskFreeRateBps}
              isLoading={activeQuery.isLoading && activeQuery.data === undefined}
            />
          )}
        </div>
      </div>

      <HistoricalDetailActiveTabPanel
        {...props}
        activeTab={activeTab}
        quantData={activeQuery.data}
        isQuantLoading={activeQuery.isLoading && activeQuery.data === undefined}
        quantError={quantError}
        onRetryQuant={() => {
          void activeQuery.refetch();
        }}
      />
    </div>
  );
}
