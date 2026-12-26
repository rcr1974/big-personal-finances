import { describe, expect, it } from "vitest";
import { DividendAnalyticsCalculator } from "@/domain/services/enrichment/DividendAnalyticsCalculator";

describe("DividendAnalyticsCalculator", () => {
  it("suma sub-céntimos exactamente en BigInt (escala 10^6), calcula YoY, CAGR 5A ignorando año parcial y ordena splits", () => {
    const result = DividendAnalyticsCalculator.calculate({
      currentYear: 2026,
      dividends: [
        { date: "2020-06-15", amount: "1.00" },
        { date: "2021-06-15", amount: "1.10" },
        { date: "2022-06-15", amount: "1.21" },
        { date: "2023-06-15", amount: "1.331" },
        { date: "2024-06-15", amount: "1.4641" },
        { date: "2025-03-15", amount: "0.805255" },
        { date: "2025-09-15", amount: "0.805255" }, // total 2025 = 1.61051 (10% anual compuesto exacto 2020->2025)
        { date: "2026-03-15", amount: "0.0345" },
        { date: "2026-06-15", amount: "0.0345" }, // total 2026 parcial = 0.069 exacto
      ],
      splits: [
        { date: "2019-05-01", numerator: 2, denominator: 1, splitRatio: "2:1" },
        { date: "2022-06-06", numerator: 3, denominator: 1, splitRatio: "3:1" },
      ],
    });

    // Filas anuales en orden descendente
    expect(result.annualRows.map((row) => row.year)).toEqual([
      2026, 2025, 2024, 2023, 2022, 2021, 2020,
    ]);

    const row2026 = result.annualRows[0];
    expect(row2026).toMatchObject({
      year: 2026,
      isCurrentPartialYear: true,
      paymentsCount: 2,
      totalAmountText: "0.069",
    });
    expect(row2026?.payments.map((p) => p.date)).toEqual([
      "2026-06-15",
      "2026-03-15",
    ]);

    const row2025 = result.annualRows[1];
    expect(row2025).toMatchObject({
      year: 2025,
      isCurrentPartialYear: false,
      paymentsCount: 2,
      totalAmountText: "1.61051",
      yoyChangeBps: 1000,
    });

    const row2020 = result.annualRows[6];
    expect(row2020?.yoyChangeBps).toBeNull();

    // KPIs: último año completo 2025, CAGR 5A exacto 2020..2025 = +1000 bps (+10,00%)
    expect(result.summary).toEqual({
      lastFullYear: {
        year: 2025,
        totalAmountText: "1.61051",
        paymentsCount: 2,
        yoyChangeBps: 1000,
      },
      cagr5yBps: 1000,
      cagrFromYear: 2020,
      cagrToYear: 2025,
      totalPaymentsCount: 9,
      splitsCount: 2,
      firstEventYear: 2019,
    });

    // Splits ordenados descendentemente por fecha
    expect(result.splits.map((s) => s.date)).toEqual([
      "2022-06-06",
      "2019-05-01",
    ]);
  });

  it("devuelve cagr5yBps=null cuando hay menos de 2 años completos", () => {
    const result = DividendAnalyticsCalculator.calculate({
      currentYear: 2026,
      dividends: [
        { date: "2025-12-10", amount: "0.50" },
        { date: "2026-03-10", amount: "0.55" },
      ],
      splits: [],
    });

    expect(result.summary.lastFullYear).toEqual({
      year: 2025,
      totalAmountText: "0.50",
      paymentsCount: 1,
      yoyChangeBps: null,
    });
    expect(result.summary.cagr5yBps).toBeNull();
    expect(result.summary.cagrFromYear).toBeNull();
    expect(result.summary.cagrToYear).toBeNull();
  });

  it("calcula CAGR con span < 5 cuando existen entre 2 y 4 años completos y maneja huecos de años en YoY", () => {
    const result = DividendAnalyticsCalculator.calculate({
      currentYear: 2026,
      dividends: [
        { date: "2023-06-01", amount: "1.00" },
        { date: "2025-06-01", amount: "1.44" }, // +20% anual compuesto en 2 años (2023->2025), hueco en 2024
      ],
      splits: [],
    });

    const row2025 = result.annualRows.find((r) => r.year === 2025);
    expect(row2025?.yoyChangeBps).toBeNull(); // falta 2024
    expect(result.summary.cagr5yBps).toBe(2000);
    expect(result.summary.cagrFromYear).toBe(2023);
    expect(result.summary.cagrToYear).toBe(2025);
  });

  it("devuelve resumen vacío limpio cuando no hay dividendos ni splits (ETF de acumulación)", () => {
    const result = DividendAnalyticsCalculator.calculate({
      currentYear: 2026,
      dividends: [],
      splits: [],
    });

    expect(result).toEqual({
      summary: {
        lastFullYear: null,
        cagr5yBps: null,
        cagrFromYear: null,
        cagrToYear: null,
        totalPaymentsCount: 0,
        splitsCount: 0,
        firstEventYear: null,
      },
      annualRows: [],
      splits: [],
    });
  });
});
