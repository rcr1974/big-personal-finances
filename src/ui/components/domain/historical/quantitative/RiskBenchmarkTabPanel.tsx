import type {
  CrisisEpisodeDto,
  InstrumentQuantitativeRowDto,
  QuantitativeComparisonAnalyticsResponseDto,
  QuantitativeInstrumentRefDto,
  RegimeBandDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CrisisEpisodesTable } from "@/ui/components/domain/historical/quantitative/CrisisEpisodesTable";
import { MonthlyBase100RegimeChart } from "@/ui/components/domain/historical/quantitative/MonthlyBase100RegimeChart";
import { QuantitativeMetricsTable } from "@/ui/components/domain/historical/quantitative/QuantitativeMetricsTable";
import { QuantitativeToolbarRow } from "@/ui/components/domain/historical/quantitative/QuantitativeToolbarRow";
import { UnderwaterDrawdownChart } from "@/ui/components/domain/historical/quantitative/UnderwaterDrawdownChart";
import { useQuantitativeSeriesSelection } from "@/ui/components/domain/historical/quantitative/useQuantitativeTabState";

const EMPTY_ROWS: readonly InstrumentQuantitativeRowDto[] = [];
const EMPTY_OPTIONS: readonly QuantitativeInstrumentRefDto[] = [];
const EMPTY_MONTHS: readonly string[] = [];
const EMPTY_BANDS: readonly RegimeBandDto[] = [];
const EMPTY_EPISODES: readonly CrisisEpisodeDto[] = [];

interface ResolvedPanelViewData {
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly benchmarkOptions: readonly QuantitativeInstrumentRefDto[];
  readonly activeBenchmarkId: string | null;
  readonly benchmarkName: string | null;
  readonly benchmarkHasMonthlyData: boolean;
  readonly effectiveRiskFreeRateBps: number;
  readonly monthsTimeline: readonly string[];
  readonly fromMonth: string | null;
  readonly regimeBands: readonly RegimeBandDto[];
  readonly crisisEpisodes: readonly CrisisEpisodeDto[];
}

function resolvePanelViewData(params: {
  readonly data: QuantitativeComparisonAnalyticsResponseDto | undefined;
  readonly selectedBenchmarkId: string | undefined;
  readonly riskFreeRateBps: number;
}): ResolvedPanelViewData {
  const { data, selectedBenchmarkId, riskFreeRateBps } = params;
  if (data === undefined) {
    return {
      rows: EMPTY_ROWS,
      benchmarkOptions: EMPTY_OPTIONS,
      activeBenchmarkId: selectedBenchmarkId ?? null,
      benchmarkName: null,
      benchmarkHasMonthlyData: true,
      effectiveRiskFreeRateBps: riskFreeRateBps,
      monthsTimeline: EMPTY_MONTHS,
      fromMonth: null,
      regimeBands: EMPTY_BANDS,
      crisisEpisodes: EMPTY_EPISODES,
    };
  }
  return {
    rows: data.rows,
    benchmarkOptions: data.benchmarkOptions,
    activeBenchmarkId: selectedBenchmarkId ?? data.benchmarkInstrumentId,
    benchmarkName: data.benchmarkName,
    benchmarkHasMonthlyData: data.benchmarkHasMonthlyData,
    effectiveRiskFreeRateBps: data.riskFreeRateBps,
    monthsTimeline: data.monthsTimeline,
    fromMonth: data.fromMonth,
    regimeBands: data.regimeBands,
    crisisEpisodes: data.crisisEpisodes,
  };
}

export interface RiskBenchmarkTabPanelProps {
  readonly data: QuantitativeComparisonAnalyticsResponseDto | undefined;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly selectedBenchmarkId: string | undefined;
  readonly onChangeBenchmarkId: (benchmarkId: string) => void;
  readonly riskFreeRateBps: number;
  readonly onChangeRiskFreeRateBps: (bps: number) => void;
  readonly searchQuery: string;
  readonly onClearSearch: () => void;
  readonly getInstrumentDetailPath: (instrumentId: string) => string;
  readonly onImportYahoo: (instrumentId?: string) => void;
  readonly onImportCsv?: ((instrumentId?: string) => void) | undefined;
}

export function RiskBenchmarkTabPanel({
  data,
  colorByInstrumentId,
  isLoading,
  error,
  onRetry,
  selectedBenchmarkId,
  onChangeBenchmarkId,
  riskFreeRateBps,
  onChangeRiskFreeRateBps,
  searchQuery,
  onClearSearch,
  getInstrumentDetailPath,
  onImportYahoo,
  onImportCsv,
}: RiskBenchmarkTabPanelProps) {
  const view = resolvePanelViewData({
    data,
    selectedBenchmarkId,
    riskFreeRateBps,
  });
  const series = useQuantitativeSeriesSelection(
    view.rows,
    view.activeBenchmarkId,
  );

  if (error !== null && data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar la analítica de riesgo y benchmark"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className="space-y-6">
      {error !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar la analítica de riesgo y benchmark"
          message={error}
          onRetry={onRetry}
        />
      )}

      <QuantitativeToolbarRow
        benchmarkOptions={view.benchmarkOptions}
        activeBenchmarkId={view.activeBenchmarkId}
        benchmarkName={view.benchmarkName}
        benchmarkHasMonthlyData={view.benchmarkHasMonthlyData}
        onChangeBenchmarkId={onChangeBenchmarkId}
        riskFreeRateBps={riskFreeRateBps}
        onChangeRiskFreeRateBps={onChangeRiskFreeRateBps}
        isLoading={isLoading}
        onImportYahoo={(instrumentId) => onImportYahoo(instrumentId)}
        {...(onImportCsv !== undefined
          ? { onImportCsv: (instrumentId) => onImportCsv(instrumentId) }
          : {})}
      />

      <MonthlyBase100RegimeChart
        monthsTimeline={view.monthsTimeline}
        fromMonth={view.fromMonth}
        eligibleRows={series.eligibleRows}
        selectedRows={series.selectedRows}
        selectedSet={series.selectedSet}
        regimeBands={view.regimeBands}
        benchmarkInstrumentId={view.activeBenchmarkId}
        benchmarkHasMonthlyData={view.benchmarkHasMonthlyData}
        colorByInstrumentId={colorByInstrumentId}
        isLoading={isLoading}
        onToggleSeries={series.handleToggleSeries}
        onRemoveSeries={series.handleRemoveSeries}
        onRestoreDefaults={series.handleRestoreDefaults}
        onImportYahoo={() => onImportYahoo(undefined)}
      />

      <UnderwaterDrawdownChart
        monthsTimeline={view.monthsTimeline}
        selectedRows={series.selectedRows}
        benchmarkInstrumentId={view.activeBenchmarkId}
        colorByInstrumentId={colorByInstrumentId}
        isLoading={isLoading}
      />

      <QuantitativeMetricsTable
        rows={view.rows}
        benchmarkInstrumentId={view.activeBenchmarkId}
        riskFreeRateBps={view.effectiveRiskFreeRateBps}
        colorByInstrumentId={colorByInstrumentId}
        isLoading={isLoading}
        searchQuery={searchQuery}
        onClearSearch={onClearSearch}
        getInstrumentDetailPath={getInstrumentDetailPath}
        onImportYahoo={(instrumentId) => onImportYahoo(instrumentId)}
      />

      <CrisisEpisodesTable
        episodes={view.crisisEpisodes}
        benchmarkInstrumentId={view.activeBenchmarkId}
        benchmarkName={view.benchmarkName}
        benchmarkHasMonthlyData={view.benchmarkHasMonthlyData}
        selectedRows={series.selectedRows}
        isLoading={isLoading}
      />
    </div>
  );
}
