import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { CorrelationRollingTabPanel } from "@/ui/components/domain/historical/quantitative/CorrelationRollingTabPanel";
import { RiskBenchmarkTabPanel } from "@/ui/components/domain/historical/quantitative/RiskBenchmarkTabPanel";
import type { QuantitativeTabState } from "@/ui/components/domain/historical/quantitative/useQuantitativeTabState";

export interface QuantitativeComparisonPanelsProps {
  readonly tabState: QuantitativeTabState;
  readonly data: QuantitativeComparisonAnalyticsResponseDto | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly fallbackErrorMessage: string;
  readonly onRetry: () => void;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly searchQuery: string;
  readonly onClearSearch: () => void;
  readonly getInstrumentDetailPath: (instrumentId: string) => string;
  readonly onImportYahoo: (instrumentId?: string) => void;
  readonly onImportCsv: (instrumentId?: string) => void;
}

export function QuantitativeComparisonPanels({
  tabState,
  data,
  isLoading,
  isError,
  error,
  fallbackErrorMessage,
  onRetry,
  colorByInstrumentId,
  searchQuery,
  onClearSearch,
  getInstrumentDetailPath,
  onImportYahoo,
  onImportCsv,
}: QuantitativeComparisonPanelsProps) {
  const resolvedError = isError
    ? error instanceof Error
      ? error.message
      : fallbackErrorMessage
    : null;
  const isInitialLoading = isLoading && data === undefined;

  if (tabState.isRiskBenchmarkTab) {
    return (
      <RiskBenchmarkTabPanel
        data={data}
        colorByInstrumentId={colorByInstrumentId}
        isLoading={isInitialLoading}
        error={resolvedError}
        onRetry={onRetry}
        selectedBenchmarkId={tabState.selectedBenchmarkId}
        onChangeBenchmarkId={tabState.setSelectedBenchmarkId}
        riskFreeRateBps={tabState.riskFreeRateBps}
        onChangeRiskFreeRateBps={tabState.setRiskFreeRateBps}
        searchQuery={searchQuery}
        onClearSearch={onClearSearch}
        getInstrumentDetailPath={getInstrumentDetailPath}
        onImportYahoo={onImportYahoo}
        onImportCsv={onImportCsv}
      />
    );
  }

  return (
    <CorrelationRollingTabPanel
      data={data}
      colorByInstrumentId={colorByInstrumentId}
      isLoading={isInitialLoading}
      error={resolvedError}
      onRetry={onRetry}
      selectedBenchmarkId={tabState.selectedBenchmarkId}
      onImportYahoo={() => onImportYahoo()}
    />
  );
}
