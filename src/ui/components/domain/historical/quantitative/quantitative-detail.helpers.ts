import type {
  DrawdownSummaryDto,
  InstrumentQuantitativeRowDto,
  QuantitativeDetailAnalyticsResponseDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { formatMonthYearLabel } from "@/ui/components/domain/historical/historical-utils";

export function interpretRSquaredLabel(rSquaredBps: number | null): string {
  if (rSquaredBps === null) return "Requiere ≥ 12 m comunes";
  if (rSquaredBps >= 8500) return "Alta replicación del índice";
  if (rSquaredBps >= 5000) return "Replicación moderada del índice";
  return "Baja correlación con el índice";
}

export function formatDetailDrawdownSubtitle(
  drawdown: DrawdownSummaryDto,
): string {
  if (drawdown.maxDrawdownBps === null) return "Requiere ≥ 12 meses";
  if (drawdown.maxDrawdownBps === 0) return "Sin caídas en el periodo";
  const period =
    drawdown.peakMonth !== null && drawdown.troughMonth !== null
      ? `${formatMonthYearLabel(drawdown.peakMonth)} → ${formatMonthYearLabel(drawdown.troughMonth)}`
      : null;
  const recovery =
    drawdown.isRecovered === true && drawdown.monthsToRecovery !== null
      ? `Recup. ${drawdown.monthsToRecovery} m`
      : drawdown.isRecovered === false
        ? "En curso"
        : null;
  if (period !== null && recovery !== null) return `${period} · ${recovery}`;
  return period ?? recovery ?? "Serie mensual";
}

export function formatDiffPp(diffBps: number | null): string {
  if (diffBps === null) return "N/D";
  const formatted = formatBpsToPercent(diffBps, {
    decimals: 1,
    showSign: true,
  });
  return `${formatted.slice(0, -1)} pp`;
}

export interface DetailChartSeriesBundle {
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly hasBenchmarkLine: boolean;
}

export function buildDetailChartSeriesRows(
  data: QuantitativeDetailAnalyticsResponseDto,
): DetailChartSeriesBundle {
  const colors = new Map<string, string>();
  const rows: InstrumentQuantitativeRowDto[] = [];

  if (data.instrumentSeries.length > 0) {
    colors.set(data.instrument.id, "var(--color-action)");
    rows.push({
      instrument: data.instrument,
      risk: data.risk,
      benchmark: data.benchmark,
      monthlySeries: data.instrumentSeries,
      rolling3y: data.rolling3y,
      rolling5y: data.rolling5y,
    });
  }

  const benchmarkRef =
    data.benchmarkInstrumentId !== null
      ? data.benchmarkOptions.find((o) => o.id === data.benchmarkInstrumentId)
      : undefined;
  const hasDistinctBenchmark =
    benchmarkRef !== undefined &&
    benchmarkRef.id !== data.instrument.id &&
    data.benchmarkHasMonthlyData &&
    data.benchmarkSeries.length > 0;

  if (hasDistinctBenchmark) {
    colors.set(benchmarkRef.id, "var(--color-series-1)");
    rows.push({
      instrument: benchmarkRef,
      risk: data.risk,
      benchmark: data.benchmark,
      monthlySeries: data.benchmarkSeries,
      rolling3y: data.rolling3y,
      rolling5y: data.rolling5y,
    });
  }

  return {
    rows,
    colorByInstrumentId: colors,
    hasBenchmarkLine: hasDistinctBenchmark,
  };
}
