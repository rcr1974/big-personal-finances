import type { MarketRegime } from "@/shared/contracts/enums.contract";
import {
  type CrisisEpisodeDto,
  type DrawdownSummaryDto,
  type InstrumentQuantitativeRowDto,
  RiskFreeRateBpsSchema,
} from "@/shared/contracts/quantitative-analytics.contract";
import {
  formatBpsToPercent,
  formatRatioToPercent,
  formatYearMonthShort,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { formatMonthYearLabel } from "@/ui/components/domain/historical/historical-utils";

export const MAX_QUANTITATIVE_CHART_SERIES = 6;

export const MARKET_REGIME_LABELS: Readonly<Record<MarketRegime, string>> = {
  crisis: "Crisis",
  recovery: "Recuperación",
  growth: "Crecimiento",
};

export type QuantitativeSortKey =
  | "name"
  | "monthsCount"
  | "cagrBps"
  | "volatilityBps"
  | "maxDrawdownBps"
  | "sharpeRatio"
  | "sortinoRatio"
  | "calmarRatio"
  | "beta"
  | "alphaBps"
  | "rSquaredBps"
  | "upsideCaptureBps";

export interface QuantitativeSortState {
  readonly key: QuantitativeSortKey;
  readonly direction: "asc" | "desc";
}

export function formatRatioValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "N/D";
  }
  const normalized = Object.is(value, -0) ? 0 : value;
  return normalized.toFixed(2).replace(".", ",");
}

export function formatRSquared(
  rSquaredBps: number | null,
  mode: "decimal" | "percent" = "decimal",
): string {
  if (rSquaredBps === null) {
    return "N/D";
  }
  if (mode === "percent") {
    return formatRatioToPercent(rSquaredBps / 10000, { decimals: 1 });
  }
  return formatRatioValue(rSquaredBps / 10000);
}

export function formatCapturePair(
  upBps: number | null,
  downBps: number | null,
): string {
  if (upBps === null && downBps === null) {
    return "N/D";
  }
  const upText =
    upBps === null ? "N/D" : formatBpsToPercent(upBps, { decimals: 0 });
  const downText =
    downBps === null ? "N/D" : formatBpsToPercent(downBps, { decimals: 0 });
  return `${upText} / ${downText}`;
}

export function formatDrawdownRecoveryText(
  drawdown: DrawdownSummaryDto,
): string | null {
  if (drawdown.maxDrawdownBps === null) {
    return null;
  }
  if (drawdown.maxDrawdownBps === 0) {
    return "Sin caída";
  }
  if (drawdown.isRecovered === true && drawdown.monthsToRecovery !== null) {
    return `Recup.: ${drawdown.monthsToRecovery} m`;
  }
  if (drawdown.isRecovered === false) {
    return "En curso";
  }
  return null;
}

export function formatCrisisEpisodePeriod(episode: CrisisEpisodeDto): string {
  return `${formatMonthYearLabel(episode.peakMonth)} → ${formatMonthYearLabel(episode.troughMonth)}`;
}

export function formatCrisisRecoverySubtitle(
  episode: CrisisEpisodeDto,
): string {
  if (!episode.isRecovered || episode.recoveryMonth === null) {
    return "Sin recuperar";
  }
  const durationSuffix =
    episode.totalDurationMonths !== null
      ? ` (${episode.totalDurationMonths} m)`
      : "";
  return `Recup. ${formatMonthYearLabel(episode.recoveryMonth)}${durationSuffix}`;
}

export function formatRiskFreeRateInput(bps: number): string {
  return formatBpsToPercent(bps, { decimals: 2 });
}

export type ParseRiskFreeRateResult =
  | { readonly ok: true; readonly bps: number }
  | { readonly ok: false; readonly error: string };

export function parseRiskFreeRateInput(raw: string): ParseRiskFreeRateResult {
  const parsedBps = parsePercentInputToBps(raw);
  if (parsedBps === null) {
    return {
      ok: false,
      error: "Introduce un porcentaje válido entre 0,00% y 20,00%",
    };
  }
  const validated = RiskFreeRateBpsSchema.safeParse(parsedBps);
  if (!validated.success) {
    return {
      ok: false,
      error:
        validated.error.issues[0]?.message ??
        "Tasa libre de riesgo fuera de rango",
    };
  }
  return { ok: true, bps: validated.data };
}

export function formatQuantitativeTickMonth(
  yearMonth: string,
  isFirstTick: boolean,
): string {
  if (isFirstTick) {
    return formatMonthYearLabel(yearMonth);
  }
  if (yearMonth.endsWith("-01")) {
    return yearMonth.slice(0, 4);
  }
  return formatYearMonthShort(yearMonth);
}

export function resolveInitialQuantitativeSeries(
  rows: readonly InstrumentQuantitativeRowDto[],
  benchmarkInstrumentId: string | null,
  maxCount = MAX_QUANTITATIVE_CHART_SERIES,
): string[] {
  const eligible = rows.filter(
    (row) => row.risk.hasSufficientMonthlyData && row.monthlySeries.length > 0,
  );
  const ordered = [
    ...eligible.filter((row) => row.instrument.id === benchmarkInstrumentId),
    ...eligible.filter((row) => row.instrument.id !== benchmarkInstrumentId),
  ];
  return ordered.slice(0, maxCount).map((row) => row.instrument.id);
}

export function reconcileQuantitativeSeriesSelection(
  previousIds: readonly string[],
  rows: readonly InstrumentQuantitativeRowDto[],
  hasUserCustomized: boolean,
  benchmarkInstrumentId: string | null,
): string[] {
  const eligibleIds = new Set(
    rows
      .filter(
        (row) =>
          row.risk.hasSufficientMonthlyData && row.monthlySeries.length > 0,
      )
      .map((row) => row.instrument.id),
  );
  const preserved = previousIds.filter((id) => eligibleIds.has(id));

  if (hasUserCustomized) {
    return preserved.slice(0, MAX_QUANTITATIVE_CHART_SERIES);
  }
  if (preserved.length === 0) {
    return resolveInitialQuantitativeSeries(rows, benchmarkInstrumentId);
  }

  const defaults = resolveInitialQuantitativeSeries(
    rows,
    benchmarkInstrumentId,
  );
  const merged = [...preserved];
  for (const id of defaults) {
    if (merged.length >= MAX_QUANTITATIVE_CHART_SERIES) {
      break;
    }
    if (!merged.includes(id)) {
      merged.push(id);
    }
  }
  return merged;
}

function getNumericSortValue(
  row: InstrumentQuantitativeRowDto,
  key: Exclude<QuantitativeSortKey, "name">,
): number | null {
  switch (key) {
    case "monthsCount":
      return row.risk.monthsCount;
    case "cagrBps":
      return row.risk.cagrBps;
    case "volatilityBps":
      return row.risk.volatilityBps;
    case "maxDrawdownBps":
      return row.risk.drawdown.maxDrawdownBps;
    case "sharpeRatio":
      return row.risk.sharpeRatio;
    case "sortinoRatio":
      return row.risk.sortinoRatio;
    case "calmarRatio":
      return row.risk.calmarRatio;
    case "beta":
      return row.benchmark.beta;
    case "alphaBps":
      return row.benchmark.alphaBps;
    case "rSquaredBps":
      return row.benchmark.rSquaredBps;
    case "upsideCaptureBps":
      return row.benchmark.upsideCaptureBps;
  }
}

export function sortQuantitativeRows(
  rows: readonly InstrumentQuantitativeRowDto[],
  sort: QuantitativeSortState | null,
): InstrumentQuantitativeRowDto[] {
  const copy = [...rows];
  if (sort === null) {
    return copy;
  }

  const multiplier = sort.direction === "asc" ? 1 : -1;

  return copy.sort((a, b) => {
    if (a.risk.hasSufficientMonthlyData !== b.risk.hasSufficientMonthlyData) {
      return a.risk.hasSufficientMonthlyData ? -1 : 1;
    }
    if (!a.risk.hasSufficientMonthlyData && !b.risk.hasSufficientMonthlyData) {
      return a.instrument.name.localeCompare(b.instrument.name, "es");
    }
    if (sort.key === "name") {
      return (
        a.instrument.name.localeCompare(b.instrument.name, "es") * multiplier
      );
    }

    const valA = getNumericSortValue(a, sort.key);
    const valB = getNumericSortValue(b, sort.key);
    if (valA === null && valB === null) {
      return a.instrument.name.localeCompare(b.instrument.name, "es");
    }
    if (valA === null) {
      return 1;
    }
    if (valB === null) {
      return -1;
    }
    if (valA === valB) {
      return a.instrument.name.localeCompare(b.instrument.name, "es");
    }
    return (valA - valB) * multiplier;
  });
}
