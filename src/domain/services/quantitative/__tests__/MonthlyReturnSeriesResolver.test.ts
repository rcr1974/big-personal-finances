import { describe, expect, it } from "vitest";
import type { MonthlyReturnLike } from "@/domain/services/instrument-analytics/rule-2b";
import { MonthlyReturnSeriesResolver } from "../MonthlyReturnSeriesResolver";

const INST_A = "11111111-1111-4111-8111-111111111111";
const INST_B = "22222222-2222-4222-8222-222222222222";

function makeRow(
  overrides: Partial<MonthlyReturnLike> & { yearMonth: string },
): MonthlyReturnLike {
  return {
    instrumentId: INST_A,
    closePrice: null,
    returnBps: null,
    source: "manual",
    ...overrides,
  };
}

describe("MonthlyReturnSeriesResolver", () => {
  it("resuelve retornos almacenados y derivados de precio en orden cronológico", () => {
    const rows: MonthlyReturnLike[] = [
      makeRow({ yearMonth: "2023-03", closePrice: "110", returnBps: null }),
      makeRow({ yearMonth: "2023-01", closePrice: "100", returnBps: 250 }),
      makeRow({ yearMonth: "2023-02", closePrice: "100", returnBps: null }),
    ];

    const series = MonthlyReturnSeriesResolver.resolveForInstrument({
      instrumentId: INST_A,
      monthlyReturns: rows,
    });

    expect(series.monthsCount).toBe(3);
    expect(series.hasMonthlyGaps).toBe(false);
    expect(
      series.points.map((p) => ({
        ym: p.yearMonth,
        bps: p.returnBps,
        origin: p.origin,
      })),
    ).toEqual([
      { ym: "2023-01", bps: 250, origin: "stored" },
      { ym: "2023-02", bps: 0, origin: "derived_from_price" },
      { ym: "2023-03", bps: 1000, origin: "derived_from_price" },
    ]);
    expect(series.byYearMonth.get("2023-03")).toBe(1000);
  });

  it("usa el precio de cierre del mes previo al rango como ancla para derivar enero", () => {
    const rows: MonthlyReturnLike[] = [
      makeRow({ yearMonth: "2021-12", closePrice: "200", returnBps: null }),
      makeRow({ yearMonth: "2022-01", closePrice: "210", returnBps: null }),
      makeRow({ yearMonth: "2022-02", closePrice: "231", returnBps: null }),
      makeRow({ yearMonth: "2023-01", closePrice: "250", returnBps: 823 }),
    ];

    const series = MonthlyReturnSeriesResolver.resolveForInstrument({
      instrumentId: INST_A,
      monthlyReturns: rows,
      fromYear: 2022,
      toYear: 2022,
    });

    expect(series.monthsCount).toBe(2);
    expect(series.hasMonthlyGaps).toBe(false);
    expect(series.points.map((p) => [p.yearMonth, p.returnBps])).toEqual([
      ["2022-01", 500],
      ["2022-02", 1000],
    ]);
  });

  it("descarta meses sin retorno ni precio previo derivable y detecta huecos de calendario", () => {
    const rows: MonthlyReturnLike[] = [
      makeRow({ yearMonth: "2024-01", closePrice: "100", returnBps: null }), // sin 2023-12 → descartado
      makeRow({ yearMonth: "2024-02", closePrice: "105", returnBps: null }), // +5,00% derivado de 2024-01
      makeRow({ yearMonth: "2024-03", closePrice: null, returnBps: null }), // sin datos → descartado
      makeRow({ yearMonth: "2024-04", closePrice: null, returnBps: 300 }), // +3,00% almacenado → hueco tras 2024-02
    ];

    const series = MonthlyReturnSeriesResolver.resolveForInstrument({
      instrumentId: INST_A,
      monthlyReturns: rows,
    });

    expect(series.monthsCount).toBe(2);
    expect(series.hasMonthlyGaps).toBe(true);
    expect(series.points.map((p) => [p.yearMonth, p.returnBps])).toEqual([
      ["2024-02", 500],
      ["2024-04", 300],
    ]);
  });

  it("agrupa múltiples instrumentos y construye una línea temporal única ordenada", () => {
    const rows: MonthlyReturnLike[] = [
      makeRow({ instrumentId: INST_A, yearMonth: "2024-02", returnBps: 100 }),
      makeRow({ instrumentId: INST_A, yearMonth: "2024-01", returnBps: 200 }),
      makeRow({ instrumentId: INST_B, yearMonth: "2024-03", returnBps: -50 }),
      makeRow({ instrumentId: INST_B, yearMonth: "2024-02", returnBps: 150 }),
    ];

    const resolvedMap = MonthlyReturnSeriesResolver.resolveMany({
      instrumentIds: [INST_A, INST_B],
      monthlyReturns: rows,
    });

    expect(resolvedMap.get(INST_A)?.monthsCount).toBe(2);
    expect(resolvedMap.get(INST_B)?.monthsCount).toBe(2);

    const timeline = MonthlyReturnSeriesResolver.buildMonthsTimeline([
      ...resolvedMap.values(),
    ]);
    expect(timeline).toEqual(["2024-01", "2024-02", "2024-03"]);
  });

  it("devuelve serie vacía y sin huecos cuando un instrumento carece de datos mensuales", () => {
    const series = MonthlyReturnSeriesResolver.resolveForInstrument({
      instrumentId: INST_A,
      monthlyReturns: [],
    });

    expect(series.monthsCount).toBe(0);
    expect(series.hasMonthlyGaps).toBe(false);
    expect(series.points).toEqual([]);
    expect(series.byYearMonth.size).toBe(0);
  });
});
