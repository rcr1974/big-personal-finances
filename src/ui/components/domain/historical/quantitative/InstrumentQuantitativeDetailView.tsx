import { CloudDownload, Upload } from "lucide-react";
import { useMemo } from "react";
import type { QuantitativeDetailAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { DetailCrisisTable } from "@/ui/components/domain/historical/quantitative/DetailCrisisTable";
import { DetailRollingCard } from "@/ui/components/domain/historical/quantitative/DetailRollingCard";
import { DetailSeriesLegend } from "@/ui/components/domain/historical/quantitative/DetailSeriesLegend";
import { MonthlyBase100RegimeChart } from "@/ui/components/domain/historical/quantitative/MonthlyBase100RegimeChart";
import { resolveDetailViewModel } from "@/ui/components/domain/historical/quantitative/quantitative-detail-kpis.helpers";
import { buildDetailChartSeriesRows } from "@/ui/components/domain/historical/quantitative/quantitative-detail.helpers";
import { QuantitativeDetailKpiGrid } from "@/ui/components/domain/historical/quantitative/QuantitativeDetailKpiGrid";
import { UnderwaterDrawdownChart } from "@/ui/components/domain/historical/quantitative/UnderwaterDrawdownChart";
import { Button } from "@/ui/components/ui/button";

export interface InstrumentQuantitativeDetailViewProps {
  readonly data: QuantitativeDetailAnalyticsResponseDto | undefined;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onImportYahoo: () => void;
  readonly onImportCsv: () => void;
}

const EMPTY_SERIES = {
  rows: [],
  colorByInstrumentId: new Map<string, string>(),
  hasBenchmarkLine: false,
} as const;

function DetailDegradedBanners({
  data,
  benchmarkLabel,
  onImportYahoo,
  onImportCsv,
}: {
  readonly data: QuantitativeDetailAnalyticsResponseDto;
  readonly benchmarkLabel: string;
  readonly onImportYahoo: () => void;
  readonly onImportCsv: () => void;
}) {
  return (
    <>
      {!data.risk.hasSufficientMonthlyData && (
        <InlineBanner
          variant="warning"
          title="Requiere al menos 12 meses de histórico mensual"
          message={`Este instrumento tiene ${data.risk.monthsCount} meses registrados. Importa su serie mensual para calcular Drawdown, Volatilidad, Sharpe, Beta y Rolling Returns.`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={onImportYahoo}>
                <CloudDownload className="h-3.5 w-3.5" />
                Importar Yahoo
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={onImportCsv}>
                <Upload className="h-3.5 w-3.5" />
                Importar CSV
              </Button>
            </div>
          }
        />
      )}
      {!data.benchmarkHasMonthlyData && (
        <InlineBanner
          variant="info"
          title="El benchmark seleccionado no tiene serie mensual suficiente"
          message={`«${benchmarkLabel}» necesita al menos 12 meses para calcular Beta, Alpha, R², Captura, bandas de regímenes y episodios de crisis.`}
        />
      )}
    </>
  );
}

export function InstrumentQuantitativeDetailView({
  data,
  isLoading,
  error,
  onRetry,
  onImportYahoo,
  onImportCsv,
}: InstrumentQuantitativeDetailViewProps) {
  const vm = useMemo(() => resolveDetailViewModel(data), [data]);
  const seriesBundle = useMemo(
    () => (data !== undefined ? buildDetailChartSeriesRows(data) : EMPTY_SERIES),
    [data],
  );
  const selectedSet = useMemo(
    () => new Set(seriesBundle.rows.map((r) => r.instrument.id)),
    [seriesBundle.rows],
  );

  if (error !== null && data === undefined) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo cargar el análisis cuantitativo"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  const hasBmLine = seriesBundle.hasBenchmarkLine;
  const legendBm = hasBmLine ? vm.benchmarkLabel : null;
  const base100Title = hasBmLine
    ? `Base 100 mensual vs. ${vm.benchmarkLabel} (con bandas de regímenes)`
    : "Base 100 mensual (con bandas de regímenes)";
  const underwaterTitle = hasBmLine
    ? `Drawdown (Underwater) vs. ${vm.benchmarkLabel}`
    : "Drawdown (Underwater)";

  return (
    <div className="space-y-6">
      {error !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo actualizar el análisis cuantitativo"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!isLoading && data !== undefined && (
        <DetailDegradedBanners
          data={data}
          benchmarkLabel={vm.benchmarkLabel}
          onImportYahoo={onImportYahoo}
          onImportCsv={onImportCsv}
        />
      )}

      <QuantitativeDetailKpiGrid
        risk={vm.risk}
        benchmark={vm.benchmark}
        benchmarkName={vm.benchmarkName}
        riskFreeRateBps={vm.riskFreeRateBps}
        isLoading={isLoading}
      />

      <MonthlyBase100RegimeChart
        title={base100Title}
        subtitle=""
        monthsTimeline={vm.monthsTimeline}
        fromMonth={vm.fromMonth}
        eligibleRows={seriesBundle.rows}
        selectedRows={seriesBundle.rows}
        selectedSet={selectedSet}
        regimeBands={vm.regimeBands}
        benchmarkInstrumentId={vm.benchmarkInstrumentId}
        benchmarkHasMonthlyData={vm.benchmarkHasMonthlyData}
        colorByInstrumentId={seriesBundle.colorByInstrumentId}
        isLoading={isLoading}
        hideSeriesControls={true}
        dashedBenchmark={true}
        headerAction={
          data !== undefined ? (
            <DetailSeriesLegend
              instrumentName={vm.instrumentName}
              benchmarkName={legendBm}
              showRegimeItems={vm.hasRegimes}
            />
          ) : undefined
        }
        onImportYahoo={onImportYahoo}
      />

      <UnderwaterDrawdownChart
        title={underwaterTitle}
        subtitle=""
        monthsTimeline={vm.monthsTimeline}
        selectedRows={seriesBundle.rows}
        benchmarkInstrumentId={vm.benchmarkInstrumentId}
        colorByInstrumentId={seriesBundle.colorByInstrumentId}
        isLoading={isLoading}
        dashedBenchmark={true}
        headerAction={
          data !== undefined ? (
            <DetailSeriesLegend
              instrumentName={vm.instrumentName}
              benchmarkName={legendBm}
              showRegimeItems={false}
            />
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DetailRollingCard
          rolling3y={vm.rolling3y}
          rolling5y={vm.rolling5y}
          isLoading={isLoading}
        />
        <DetailCrisisTable
          instrumentId={vm.instrumentId}
          episodes={vm.crisisEpisodes}
          benchmarkName={vm.benchmarkName}
          benchmarkHasMonthlyData={vm.benchmarkHasMonthlyData}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
