import { describe, expect, it } from "vitest";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ResolvedMonthlySeries } from "../MonthlyReturnSeriesResolver";
import { CorrelationMatrixCalculator } from "../CorrelationMatrixCalculator";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";
const ID_SHORT = "44444444-4444-4444-8444-444444444444";

function buildSeries(
  instrumentId: string,
  startYear: number,
  startMonth: number,
  returnsBps: readonly number[],
): ResolvedMonthlySeries {
  let ym = YearMonth.of(startYear, startMonth);
  const points = returnsBps.map((returnBps) => {
    const pt = {
      yearMonth: ym.toString(),
      ym,
      returnBps,
      origin: "stored" as const,
    };
    ym = ym.next();
    return pt;
  });

  return {
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: false,
    byYearMonth: new Map(points.map((p) => [p.yearMonth, p.returnBps])),
  };
}

describe("CorrelationMatrixCalculator", () => {
  it("calcula correlación perfecta (+1), inversa (-1) y ortogonal (0) con simetría exacta", () => {
    const patternA = [
      200, 200, -200, -200, 200, 200, -200, -200, 200, 200, -200, -200,
      200, 200, -200, -200, 200, 200, -200, -200, 200, 200, -200, -200,
    ];
    const patternInverse = patternA.map((v) => -v);
    const patternOrtho = [
      100, -100, 100, -100, 100, -100, 100, -100, 100, -100, 100, -100,
      100, -100, 100, -100, 100, -100, 100, -100, 100, -100, 100, -100,
    ];

    const seriesById = new Map<string, ResolvedMonthlySeries>([
      [ID_A, buildSeries(ID_A, 2023, 1, patternA)],
      [ID_B, buildSeries(ID_B, 2023, 1, patternInverse)],
      [ID_C, buildSeries(ID_C, 2023, 1, patternOrtho)],
    ]);

    const matrix = CorrelationMatrixCalculator.calculate({
      instrumentIds: [ID_A, ID_B, ID_C],
      seriesByInstrumentId: seriesById,
    });

    const cell = (row: string, col: string) =>
      matrix.cells.find(
        (c) => c.rowInstrumentId === row && c.colInstrumentId === col,
      );

    expect(matrix.instrumentIds).toEqual([ID_A, ID_B, ID_C]);
    expect(matrix.cells).toHaveLength(9);

    expect(cell(ID_A, ID_A)).toEqual({
      rowInstrumentId: ID_A,
      colInstrumentId: ID_A,
      correlation: 1,
      commonMonthsCount: 24,
      isLowSample: false,
    });
    expect(cell(ID_A, ID_B)).toEqual({
      rowInstrumentId: ID_A,
      colInstrumentId: ID_B,
      correlation: -1,
      commonMonthsCount: 24,
      isLowSample: false,
    });
    expect(cell(ID_B, ID_A)?.correlation).toBe(cell(ID_A, ID_B)?.correlation);
    expect(cell(ID_A, ID_C)?.correlation).toBe(0);
    expect(cell(ID_C, ID_A)?.correlation).toBe(0);
  });

  it("marca isLowSample=true entre 12 y 23 meses comunes y devuelve null si hay menos de 12", () => {
    const returns15 = [
      100, -100, 200, -200, 300, -150, 50, 250, -50, 150, -100, 200, 100, -50, 80,
    ];
    const returns11 = returns15.slice(0, 11);

    const seriesById = new Map<string, ResolvedMonthlySeries>([
      [ID_A, buildSeries(ID_A, 2024, 1, returns15)],
      [ID_B, buildSeries(ID_B, 2024, 1, returns15)],
      [ID_SHORT, buildSeries(ID_SHORT, 2024, 1, returns11)],
    ]);

    const matrix = CorrelationMatrixCalculator.calculate({
      instrumentIds: [ID_A, ID_B, ID_SHORT],
      seriesByInstrumentId: seriesById,
    });

    const cell = (row: string, col: string) =>
      matrix.cells.find(
        (c) => c.rowInstrumentId === row && c.colInstrumentId === col,
      );

    expect(cell(ID_A, ID_B)).toEqual({
      rowInstrumentId: ID_A,
      colInstrumentId: ID_B,
      correlation: 1,
      commonMonthsCount: 15,
      isLowSample: true,
    });
    expect(cell(ID_SHORT, ID_SHORT)).toEqual({
      rowInstrumentId: ID_SHORT,
      colInstrumentId: ID_SHORT,
      correlation: null,
      commonMonthsCount: 11,
      isLowSample: true,
    });
    expect(cell(ID_A, ID_SHORT)).toEqual({
      rowInstrumentId: ID_A,
      colInstrumentId: ID_SHORT,
      correlation: null,
      commonMonthsCount: 11,
      isLowSample: true,
    });
  });

  it("devuelve null fuera de la diagonal si una serie tiene varianza cero", () => {
    const constant = Array(24).fill(100);
    const variable = [
      100, -100, 200, -200, 100, -100, 200, -200, 100, -100, 200, -200,
      100, -100, 200, -200, 100, -100, 200, -200, 100, -100, 200, -200,
    ];

    const seriesById = new Map<string, ResolvedMonthlySeries>([
      [ID_A, buildSeries(ID_A, 2023, 1, constant)],
      [ID_B, buildSeries(ID_B, 2023, 1, variable)],
    ]);

    const matrix = CorrelationMatrixCalculator.calculate({
      instrumentIds: [ID_A, ID_B],
      seriesByInstrumentId: seriesById,
    });

    const offDiag = matrix.cells.find(
      (c) => c.rowInstrumentId === ID_A && c.colInstrumentId === ID_B,
    );
    const diag = matrix.cells.find(
      (c) => c.rowInstrumentId === ID_A && c.colInstrumentId === ID_A,
    );

    expect(offDiag?.correlation).toBeNull();
    expect(diag?.correlation).toBe(1);
  });
});
