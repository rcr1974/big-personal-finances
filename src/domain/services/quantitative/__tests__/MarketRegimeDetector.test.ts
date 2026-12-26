import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { DrawdownCalculator } from "../DrawdownCalculator";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { MarketRegimeDetector } from "../MarketRegimeDetector";

const BENCH_ID = "11111111-1111-4111-8111-111111111111";
const BOND_ID = "22222222-2222-4222-8222-222222222222";
const GAP_ID = "33333333-3333-4333-8333-333333333333";

function buildSeries(
  instrumentId: string,
  startYear: number,
  startMonth: number,
  returnsBps: readonly (number | null)[],
): ResolvedMonthlySeries {
  let ym = YearMonth.of(startYear, startMonth);
  const points = [];
  for (const returnBps of returnsBps) {
    if (returnBps !== null) {
      points.push({
        yearMonth: ym.toString(),
        ym,
        returnBps,
        origin: "stored" as const,
      });
    }
    ym = ym.next();
  }

  return {
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: returnsBps.some((v) => v === null),
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("MarketRegimeDetector", () => {
  it("devuelve bandas y episodios vacíos si el benchmark tiene menos de 12 meses", () => {
    const bench = buildSeries(BENCH_ID, 2024, 1, [100, -1500, 500]);
    const analysis = DrawdownCalculator.analyze(bench);

    const detected = MarketRegimeDetector.detect({
      benchmarkTrajectory: analysis.trajectory,
      instrumentSeriesList: [bench],
    });

    expect(detected).toEqual({
      regimeBands: [],
      crisisEpisodes: [],
    });
  });

  it("ignora correcciones menores a -10,00% (-990 bps) dejando toda la serie en growth", () => {
    const bench = buildSeries(BENCH_ID, 2023, 1, [
      500, -990, 600, 600, 100, 100, 100, 100, 100, 100, 100, 100,
    ]);
    const analysis = DrawdownCalculator.analyze(bench);

    const detected = MarketRegimeDetector.detect({
      benchmarkTrajectory: analysis.trajectory,
      instrumentSeriesList: [bench],
    });

    expect(detected.crisisEpisodes).toEqual([]);
    expect(detected.regimeBands).toEqual([
      { regime: "growth", fromMonth: "2023-01", toMonth: "2023-12" },
    ]);
  });

  it("clasifica growth, crisis y recovery en el umbral exacto -1000 bps y agrupa bandas contiguas", () => {
    const bench = buildSeries(BENCH_ID, 2023, 1, [
      1000, // 2023-01: 110.00 (pico -> growth)
      -1000, // 2023-02: 99.00 (-1000 bps -> crisis)
      500, // 2023-03: 103.95 (recovery)
      582, // 2023-04: 110.00 (0 bps -> recovery)
      100, // 2023-05..2023-12: growth
      100,
      100,
      100,
      100,
      100,
      100,
      100,
    ]);
    const analysis = DrawdownCalculator.analyze(bench);

    const detected = MarketRegimeDetector.detect({
      benchmarkTrajectory: analysis.trajectory,
      instrumentSeriesList: [bench],
    });

    expect(detected.regimeBands).toEqual([
      { regime: "growth", fromMonth: "2023-01", toMonth: "2023-01" },
      { regime: "crisis", fromMonth: "2023-02", toMonth: "2023-02" },
      { regime: "recovery", fromMonth: "2023-03", toMonth: "2023-04" },
      { regime: "growth", fromMonth: "2023-05", toMonth: "2023-12" },
    ]);
    expect(detected.crisisEpisodes).toHaveLength(1);
    expect(detected.crisisEpisodes[0]).toEqual({
      id: "2023-01_2023-02",
      peakMonth: "2023-01",
      troughMonth: "2023-02",
      recoveryMonth: "2023-04",
      isRecovered: true,
      totalDurationMonths: 3,
      benchmarkDrawdownBps: -1000,
      instrumentResults: [
        {
          instrumentId: BENCH_ID,
          drawdownBps: -1000,
          diffVsBenchmarkBps: 0,
        },
      ],
    });
  });

  it("ordena múltiples episodios del más reciente al más antiguo y exige cobertura completa por instrumento", () => {
    const bench = buildSeries(BENCH_ID, 2022, 1, [
      500, // 2022-01 (pico 1)
      -1000, // 2022-02 (crisis 1, mes 1)
      -1000, // 2022-03 (crisis 1, suelo: -1900 bps)
      2500, // 2022-04 (recupera episodio 1)
      200, // 2022-05
      200, // 2022-06 (pico 2)
      -1200, // 2022-07 (crisis 2, suelo: -1200 bps)
      1500, // 2022-08 (recupera episodio 2)
      100, // 2022-09
      100, // 2022-10
      100, // 2022-11
      100, // 2022-12
    ]);

    // Renta fija defensiva: +100 bps y +100 bps en crisis 1 (+201 bps compuesto), +300 bps en crisis 2
    const bond = buildSeries(BOND_ID, 2022, 1, [
      50, 100, 100, 50, 50, 50, 300, 50, 50, 50, 50, 50,
    ]);

    // Instrumento con hueco en 2022-03 (pierde cobertura en crisis 1, sí tiene 2022-07 en crisis 2)
    const partial = buildSeries(GAP_ID, 2022, 1, [
      500, -800, null, 2000, 100, 100, -1000, 1000, 100, 100, 100, 100,
    ]);

    const analysis = DrawdownCalculator.analyze(bench);
    const detected = MarketRegimeDetector.detect({
      benchmarkTrajectory: analysis.trajectory,
      instrumentSeriesList: [bench, bond, partial],
    });

    expect(detected.crisisEpisodes).toHaveLength(2);
    // Más reciente primero (2022-06 -> 2022-07)
    expect(detected.crisisEpisodes[0]?.peakMonth).toBe("2022-06");
    expect(detected.crisisEpisodes[0]?.benchmarkDrawdownBps).toBe(-1200);
    expect(detected.crisisEpisodes[0]?.instrumentResults).toEqual([
      { instrumentId: BENCH_ID, drawdownBps: -1200, diffVsBenchmarkBps: 0 },
      { instrumentId: BOND_ID, drawdownBps: 300, diffVsBenchmarkBps: 1500 },
      { instrumentId: GAP_ID, drawdownBps: -1000, diffVsBenchmarkBps: 200 },
    ]);

    // Más antiguo segundo (2022-01 -> 2022-03)
    expect(detected.crisisEpisodes[1]?.peakMonth).toBe("2022-01");
    expect(detected.crisisEpisodes[1]?.troughMonth).toBe("2022-03");
    expect(detected.crisisEpisodes[1]?.benchmarkDrawdownBps).toBe(-1900);
    expect(detected.crisisEpisodes[1]?.instrumentResults).toEqual([
      { instrumentId: BENCH_ID, drawdownBps: -1900, diffVsBenchmarkBps: 0 },
      { instrumentId: BOND_ID, drawdownBps: 201, diffVsBenchmarkBps: 2101 },
      { instrumentId: GAP_ID, drawdownBps: null, diffVsBenchmarkBps: null },
    ]);
  });

  it("marca recovery abierto hasta el final cuando una crisis no se ha recuperado", () => {
    const bench = buildSeries(BENCH_ID, 2024, 1, [
      100, 100, 100, 100, 100, 100, 100, 100, // 2024-01..08 growth
      -1500, // 2024-09 crisis
      -500, // 2024-10 crisis (suelo)
      400, // 2024-11 recovery
      300, // 2024-12 recovery (sin recuperar)
    ]);
    const analysis = DrawdownCalculator.analyze(bench);

    const detected = MarketRegimeDetector.detect({
      benchmarkTrajectory: analysis.trajectory,
      instrumentSeriesList: [bench],
    });

    expect(detected.regimeBands).toEqual([
      { regime: "growth", fromMonth: "2024-01", toMonth: "2024-08" },
      { regime: "crisis", fromMonth: "2024-09", toMonth: "2024-10" },
      { regime: "recovery", fromMonth: "2024-11", toMonth: "2024-12" },
    ]);
    expect(detected.crisisEpisodes[0]).toMatchObject({
      peakMonth: "2024-08",
      troughMonth: "2024-10",
      recoveryMonth: null,
      isRecovered: false,
      totalDurationMonths: null,
    });
  });
});
