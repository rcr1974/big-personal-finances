import { useState } from "react";
import type {
  CorrelationMatrixDto,
  InstrumentQuantitativeRowDto,
  QuantitativeComparisonAnalyticsResponseDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CorrelationHeatmapCard } from "@/ui/components/domain/historical/quantitative/CorrelationHeatmapCard";
import { RollingReturnsChart } from "@/ui/components/domain/historical/quantitative/RollingReturnsChart";
import { RollingReturnsSummaryTable } from "@/ui/components/domain/historical/quantitative/RollingReturnsSummaryTable";
import type { RollingWindowOption } from "@/ui/components/domain/historical/quantitative/rolling-returns.helpers";
import { useQuantitativeSeriesSelection } from "@/ui/components/domain/historical/quantitative/useQuantitativeTabState";

const EMPTY_ROWS: readonly InstrumentQuantitativeRowDto[] = [];
const EMPTY_MATRIX: CorrelationMatrixDto = { instrumentIds: [], cells: [] };

export interface CorrelationRollingTabPanelProps {
  readonly data: QuantitativeComparisonAnalyticsResponseDto | undefined;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly selectedBenchmarkId: string | undefined;
  readonly onImportYahoo?: (() => void) | undefined;
}

export function CorrelationRollingTabPanel({
  data,
  colorByInstrumentId,
  isLoading,
  error,
  onRetry,
  selectedBenchmarkId,
  onImportYahoo,
}: CorrelationRollingTabPanelProps) {
  const [windowMonths, setWindowMonths] = useState<RollingWindowOption>(36);

  const rows = data?.rows ?? EMPTY_ROWS;
  const matrix = data?.correlationMatrix ?? EMPTY_MATRIX;
  const activeBenchmarkId =
    selectedBenchmarkId ?? data?.benchmarkInstrumentId ?? null;
  const series = useQuantitativeSeriesSelection(rows, activeBenchmarkId);

  if (error !== null && data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar la analítica de correlación y rolling"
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
          title="No se pudo actualizar la analítica de correlación y rolling"
          message={error}
          onRetry={onRetry}
        />
      )}

      <CorrelationHeatmapCard
        rows={rows}
        matrix={matrix}
        benchmarkInstrumentId={activeBenchmarkId}
        isLoading={isLoading}
        onImportYahoo={onImportYahoo}
      />

      <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
        <RollingReturnsChart
          windowMonths={windowMonths}
          onChangeWindowMonths={setWindowMonths}
          eligibleRows={series.eligibleRows}
          selectedRows={series.selectedRows}
          selectedSet={series.selectedSet}
          benchmarkInstrumentId={activeBenchmarkId}
          colorByInstrumentId={colorByInstrumentId}
          isLoading={isLoading}
          onToggleSeries={series.handleToggleSeries}
          onRemoveSeries={series.handleRemoveSeries}
          onRestoreDefaults={series.handleRestoreDefaults}
        />

        {!isLoading && series.selectedRows.length > 0 && (
          <RollingReturnsSummaryTable
            rows={series.selectedRows}
            windowMonths={windowMonths}
            colorByInstrumentId={colorByInstrumentId}
          />
        )}
      </section>
    </div>
  );
}
