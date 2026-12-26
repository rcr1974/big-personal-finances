import type {
  BenchmarkMetricsDto,
  CrisisEpisodeDto,
  QuantitativeDetailAnalyticsResponseDto,
  RegimeBandDto,
  RiskMetricsDto,
  RollingReturnSummaryDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import type { KpiCardTone } from "@/ui/components/KpiCard";
import {
  formatDetailDrawdownSubtitle,
  interpretRSquaredLabel,
} from "@/ui/components/domain/historical/quantitative/quantitative-detail.helpers";
import {
  formatCapturePair,
  formatRatioValue,
  formatRSquared,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

export interface DetailKpiDescriptor {
  readonly title: string;
  readonly value: string;
  readonly subtitle: string | undefined;
  readonly tone: KpiCardTone;
}

function resolveSignedTone(valueBps: number | null): KpiCardTone {
  if (valueBps === null || valueBps === 0) return "default";
  return valueBps > 0 ? "positive" : "negative";
}

function formatSharpeSortino(
  sharpe: number | null,
  sortino: number | null,
): string {
  const s = formatRatioValue(sharpe);
  const so = formatRatioValue(sortino);
  return s === "N/D" && so === "N/D" ? "N/D" : `${s} / ${so}`;
}

function buildMaxDrawdownKpi(
  risk: RiskMetricsDto | undefined,
): DetailKpiDescriptor {
  const maxDd = risk?.drawdown.maxDrawdownBps ?? null;
  return {
    title: "Máximo Drawdown",
    value: formatBpsToPercent(maxDd, { decimals: 2 }),
    subtitle:
      risk !== undefined ? formatDetailDrawdownSubtitle(risk.drawdown) : undefined,
    tone: maxDd !== null && maxDd < 0 ? "negative" : "default",
  };
}

function buildVolatilitySubtitle(
  risk: RiskMetricsDto | undefined,
): string | undefined {
  if (risk === undefined) return undefined;
  return `${risk.monthsCount} meses${risk.hasMonthlyGaps ? " · Con huecos" : ""}`;
}

export function buildDetailRiskKpis(
  risk: RiskMetricsDto | undefined,
  riskFreeRateBps: number,
): readonly DetailKpiDescriptor[] {
  return [
    buildMaxDrawdownKpi(risk),
    {
      title: "Volatilidad anualizada",
      value: formatBpsToPercent(risk?.volatilityBps ?? null, { decimals: 2 }),
      subtitle: buildVolatilitySubtitle(risk),
      tone: "default",
    },
    {
      title: "Sharpe / Sortino",
      value: formatSharpeSortino(
        risk?.sharpeRatio ?? null,
        risk?.sortinoRatio ?? null,
      ),
      subtitle: `Rf ${formatBpsToPercent(riskFreeRateBps, { decimals: 2 })}`,
      tone: "default",
    },
    {
      title: "Ratio de Calmar",
      value: formatRatioValue(risk?.calmarRatio ?? null),
      subtitle: "CAGR / |MDD|",
      tone: "default",
    },
  ];
}

function buildCaptureKpi(
  benchmark: BenchmarkMetricsDto | undefined,
): DetailKpiDescriptor {
  const upMonths = benchmark?.upMonthsCount ?? 0;
  const downMonths = benchmark?.downMonthsCount ?? 0;
  const subtitle =
    upMonths + downMonths > 0
      ? `${upMonths} m alcistas · ${downMonths} m bajistas`
      : "Requiere ≥ 12 m comunes";

  return {
    title: "Captura Alcista / Bajista",
    value: formatCapturePair(
      benchmark?.upsideCaptureBps ?? null,
      benchmark?.downsideCaptureBps ?? null,
    ),
    subtitle,
    tone: "default",
  };
}

function buildRSquaredKpi(
  rSquaredBps: number | null,
): DetailKpiDescriptor {
  return {
    title: "R²",
    value: formatRSquared(rSquaredBps, "percent"),
    subtitle: interpretRSquaredLabel(rSquaredBps),
    tone: "default",
  };
}

export function buildDetailBenchmarkKpis(
  benchmark: BenchmarkMetricsDto | undefined,
  benchmarkName: string | null,
): readonly DetailKpiDescriptor[] {
  const alphaBps = benchmark?.alphaBps ?? null;
  return [
    {
      title: "Beta",
      value: formatRatioValue(benchmark?.beta ?? null),
      subtitle: "Sensibilidad al índice",
      tone: "default",
    },
    {
      title: "Alpha anualizado",
      value: formatBpsToPercent(alphaBps, { decimals: 2, showSign: true }),
      subtitle: `Sobre ${benchmarkName ?? "Benchmark"}`,
      tone: resolveSignedTone(alphaBps),
    },
    buildRSquaredKpi(benchmark?.rSquaredBps ?? null),
    buildCaptureKpi(benchmark),
  ];
}

export interface ResolvedDetailViewModel {
  readonly instrumentId: string | undefined;
  readonly instrumentName: string;
  readonly benchmarkInstrumentId: string | null;
  readonly benchmarkName: string | null;
  readonly benchmarkLabel: string;
  readonly benchmarkHasMonthlyData: boolean;
  readonly riskFreeRateBps: number;
  readonly fromMonth: string | null;
  readonly monthsTimeline: readonly string[];
  readonly regimeBands: readonly RegimeBandDto[];
  readonly crisisEpisodes: readonly CrisisEpisodeDto[];
  readonly risk: RiskMetricsDto | undefined;
  readonly benchmark: BenchmarkMetricsDto | undefined;
  readonly rolling3y: RollingReturnSummaryDto | undefined;
  readonly rolling5y: RollingReturnSummaryDto | undefined;
  readonly hasRegimes: boolean;
}

const EMPTY_DETAIL_VIEW_MODEL: ResolvedDetailViewModel = {
  instrumentId: undefined,
  instrumentName: "",
  benchmarkInstrumentId: null,
  benchmarkName: null,
  benchmarkLabel: "Benchmark",
  benchmarkHasMonthlyData: false,
  riskFreeRateBps: 200,
  fromMonth: null,
  monthsTimeline: [],
  regimeBands: [],
  crisisEpisodes: [],
  risk: undefined,
  benchmark: undefined,
  rolling3y: undefined,
  rolling5y: undefined,
  hasRegimes: false,
};

export function resolveDetailViewModel(
  data: QuantitativeDetailAnalyticsResponseDto | undefined,
): ResolvedDetailViewModel {
  if (data === undefined) return EMPTY_DETAIL_VIEW_MODEL;
  return {
    instrumentId: data.instrument.id,
    instrumentName: data.instrument.name,
    benchmarkInstrumentId: data.benchmarkInstrumentId,
    benchmarkName: data.benchmarkName,
    benchmarkLabel: data.benchmarkName ?? "Benchmark",
    benchmarkHasMonthlyData: data.benchmarkHasMonthlyData,
    riskFreeRateBps: data.riskFreeRateBps,
    fromMonth: data.fromMonth,
    monthsTimeline: data.monthsTimeline,
    regimeBands: data.regimeBands,
    crisisEpisodes: data.crisisEpisodes,
    risk: data.risk,
    benchmark: data.benchmark,
    rolling3y: data.rolling3y,
    rolling5y: data.rolling5y,
    hasRegimes: data.benchmarkHasMonthlyData && data.regimeBands.length > 0,
  };
}
