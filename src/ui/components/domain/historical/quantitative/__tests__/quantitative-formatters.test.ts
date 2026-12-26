import { describe, expect, it } from "vitest";
import type {
  CrisisEpisodeDto,
  DrawdownSummaryDto,
  InstrumentQuantitativeRowDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import {
  formatCapturePair,
  formatCrisisEpisodePeriod,
  formatCrisisRecoverySubtitle,
  formatDrawdownRecoveryText,
  formatQuantitativeTickMonth,
  formatRatioValue,
  formatRiskFreeRateInput,
  formatRSquared,
  MARKET_REGIME_LABELS,
  MAX_QUANTITATIVE_CHART_SERIES,
  parseRiskFreeRateInput,
  reconcileQuantitativeSeriesSelection,
  resolveInitialQuantitativeSeries,
  sortQuantitativeRows,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

function makeRow(
  id: string,
  name: string,
  overrides?: {
    isBenchmark?: boolean;
    hasSufficientMonthlyData?: boolean;
    monthsCount?: number;
    cagrBps?: number | null;
    sharpeRatio?: number | null;
    maxDrawdownBps?: number | null;
    beta?: number | null;
  },
): InstrumentQuantitativeRowDto {
  return {
    instrument: {
      id,
      name,
      isinOrTicker: null,
      yahooTicker: null,
      type: overrides?.isBenchmark ? "index" : "fund",
      isBenchmark: overrides?.isBenchmark ?? false,
    },
    risk: {
      monthsCount: overrides?.monthsCount ?? 60,
      hasSufficientMonthlyData: overrides?.hasSufficientMonthlyData ?? true,
      hasMonthlyGaps: false,
      cagrBps: overrides?.cagrBps ?? 1000,
      volatilityBps: 1400,
      sharpeRatio: overrides?.sharpeRatio ?? 0.68,
      sortinoRatio: 0.98,
      calmarRatio: 0.7,
      drawdown: {
        maxDrawdownBps: overrides?.maxDrawdownBps ?? -1640,
        peakMonth: "2021-12",
        troughMonth: "2022-09",
        recoveryMonth: "2023-11",
        monthsToRecovery: 14,
        totalDurationMonths: 23,
        monthsSinceTrough: 14,
        isRecovered: true,
      },
    },
    benchmark: {
      commonMonthsCount: 60,
      beta: overrides?.beta ?? 1,
      alphaBps: 0,
      rSquaredBps: 9840,
      upsideCaptureBps: 10400,
      downsideCaptureBps: 8800,
      upMonthsCount: 38,
      downMonthsCount: 22,
    },
    monthlySeries: [
      { yearMonth: "2021-01", base100: 100, drawdownBps: 0 },
      { yearMonth: "2021-02", base100: 102, drawdownBps: 0 },
    ],
    rolling3y: {
      windowMonths: 36,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    },
    rolling5y: {
      windowMonths: 60,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    },
  };
}

describe("quantitative-formatters", () => {
  it("formatea ratios, R² y pares de captura en es-ES", () => {
    expect(formatRatioValue(0.68)).toBe("0,68");
    expect(formatRatioValue(-0.12)).toBe("-0,12");
    expect(formatRatioValue(null)).toBe("N/D");

    expect(formatRSquared(9840)).toBe("0,98");
    expect(formatRSquared(10000)).toBe("1,00");
    expect(formatRSquared(9840, "percent")).toBe("98,4%");
    expect(formatRSquared(null)).toBe("N/D");

    expect(formatCapturePair(10400, 8800)).toBe("104% / 88%");
    expect(formatCapturePair(10400, null)).toBe("104% / N/D");
    expect(formatCapturePair(null, null)).toBe("N/D");
  });

  it("formatea textos de recuperación de Drawdown y episodios de crisis", () => {
    const recovered: DrawdownSummaryDto = {
      maxDrawdownBps: -1640,
      peakMonth: "2021-12",
      troughMonth: "2022-09",
      recoveryMonth: "2023-11",
      monthsToRecovery: 14,
      totalDurationMonths: 23,
      monthsSinceTrough: 14,
      isRecovered: true,
    };
    expect(formatDrawdownRecoveryText(recovered)).toBe("Recup.: 14 m");

    expect(
      formatDrawdownRecoveryText({
        ...recovered,
        recoveryMonth: null,
        monthsToRecovery: null,
        isRecovered: false,
      }),
    ).toBe("En curso");

    expect(
      formatDrawdownRecoveryText({
        ...recovered,
        maxDrawdownBps: 0,
        peakMonth: null,
        troughMonth: null,
        recoveryMonth: null,
        monthsToRecovery: null,
      }),
    ).toBe("Sin caída");

    expect(
      formatDrawdownRecoveryText({
        ...recovered,
        maxDrawdownBps: null,
      }),
    ).toBeNull();

    const episode: CrisisEpisodeDto = {
      id: "2021-12_2022-09",
      peakMonth: "2021-12",
      troughMonth: "2022-09",
      recoveryMonth: "2024-01",
      isRecovered: true,
      totalDurationMonths: 25,
      benchmarkDrawdownBps: -1640,
      instrumentResults: [],
    };
    expect(formatCrisisEpisodePeriod(episode)).toBe("Dic 2021 → Sep 2022");
    expect(formatCrisisRecoverySubtitle(episode)).toBe("Recup. Ene 2024 (25 m)");
    expect(
      formatCrisisRecoverySubtitle({
        ...episode,
        recoveryMonth: null,
        isRecovered: false,
        totalDurationMonths: null,
      }),
    ).toBe("Sin recuperar");

    expect(MARKET_REGIME_LABELS.crisis).toBe("Crisis");
    expect(MARKET_REGIME_LABELS.recovery).toBe("Recuperación");
    expect(MARKET_REGIME_LABELS.growth).toBe("Crecimiento");
  });

  it("formatea y valida la tasa libre de riesgo Rf (0..2000 bps)", () => {
    expect(formatRiskFreeRateInput(200)).toBe("2,00%");
    expect(formatRiskFreeRateInput(0)).toBe("0,00%");

    expect(parseRiskFreeRateInput("2,50%")).toEqual({ ok: true, bps: 250 });
    expect(parseRiskFreeRateInput("0")).toEqual({ ok: true, bps: 0 });
    expect(parseRiskFreeRateInput("25")).toEqual({
      ok: false,
      error: "Máximo 20,00%",
    });
    expect(parseRiskFreeRateInput("-1")).toEqual({
      ok: false,
      error: "Mínimo 0,00%",
    });
    expect(parseRiskFreeRateInput("abc").ok).toBe(false);
  });

  it("formatea ticks de eje X y reconcilia hasta 6 series seleccionadas priorizando benchmark", () => {
    expect(formatQuantitativeTickMonth("2021-01", true)).toBe("Ene 2021");
    expect(formatQuantitativeTickMonth("2022-01", false)).toBe("2022");
    expect(formatQuantitativeTickMonth("2022-06", false)).toBe("Jun 22");

    const rows = Array.from({ length: 8 }, (_, idx) =>
      makeRow(`id-${idx}`, `Inst ${idx}`, {
        isBenchmark: idx === 3,
        hasSufficientMonthlyData: idx !== 7,
      }),
    );

    const initial = resolveInitialQuantitativeSeries(rows, "id-3");
    expect(initial).toHaveLength(MAX_QUANTITATIVE_CHART_SERIES);
    expect(initial[0]).toBe("id-3");
    expect(initial).not.toContain("id-7");

    const custom = reconcileQuantitativeSeriesSelection(
      ["id-1", "id-2", "missing-id"],
      rows,
      true,
      "id-3",
    );
    expect(custom).toEqual(["id-1", "id-2"]);
  });

  it("ordena filas manteniendo las degradadas (< 12 meses) siempre al final", () => {
    const bm = makeRow("bm", "MSCI World", {
      isBenchmark: true,
      cagrBps: 1140,
      sharpeRatio: 0.68,
    });
    const sp = makeRow("sp", "Fidelity S&P 500", {
      cagrBps: 1410,
      sharpeRatio: 0.76,
    });
    const annualOnly = makeRow("annual", "Cobas Selección FI", {
      hasSufficientMonthlyData: false,
      monthsCount: 0,
      cagrBps: null,
      sharpeRatio: null,
    });

    const sortedDesc = sortQuantitativeRows([annualOnly, bm, sp], {
      key: "cagrBps",
      direction: "desc",
    });
    expect(sortedDesc.map((row) => row.instrument.id)).toEqual([
      "sp",
      "bm",
      "annual",
    ]);

    const sortedAsc = sortQuantitativeRows([annualOnly, sp, bm], {
      key: "cagrBps",
      direction: "asc",
    });
    expect(sortedAsc.map((row) => row.instrument.id)).toEqual([
      "bm",
      "sp",
      "annual",
    ]);
  });
});
