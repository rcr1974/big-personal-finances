import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDailySeries } from "@/domain/ports/MarketDataProvider";
import {
  MarketHistoryAggregator,
  type ExistingAnnualRecord,
  type ExistingMonthlyRecord,
} from "@/domain/services/MarketHistoryAggregator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

function createFakeClock(todayIso: string): Clock {
  const ym = YearMonth.fromIsoDate(todayIso);
  const nowIso = `${todayIso}T12:00:00.000Z`;
  return {
    now: () => new Date(nowIso),
    nowIso: () => nowIso,
    todayIso: () => todayIso,
    currentYearMonth: () => ym,
  };
}

describe("MarketHistoryAggregator (Spec 17 — S41)", () => {
  describe("Resolución de ventanas con lookback y bloqueo de periodos futuros", () => {
    it("resuelve ventana mensual con lookback de 1 mes y último día natural (incluyendo febrero bisiesto y no bisiesto)", () => {
      const clock = createFakeClock("2026-03-15");

      expect(
        MarketHistoryAggregator.resolveMonthlyRangeWindow(
          "2024-01",
          "2024-02",
          clock,
        ),
      ).toEqual({
        fromDate: "2023-12-01",
        toDate: "2024-02-29",
      });

      expect(
        MarketHistoryAggregator.resolveMonthlyRangeWindow(
          "2025-02",
          "2025-02",
          clock,
        ),
      ).toEqual({
        fromDate: "2025-01-01",
        toDate: "2025-02-28",
      });

      // Mes en curso: acotado a todayIso del Clock
      expect(
        MarketHistoryAggregator.resolveMonthlyRangeWindow(
          "2026-01",
          "2026-03",
          clock,
        ),
      ).toEqual({
        fromDate: "2025-12-01",
        toDate: "2026-03-15",
      });
    });

    it("rechaza meses futuros y rangos mensuales invertidos con ValidationError", () => {
      const clock = createFakeClock("2026-03-15");

      expect(() =>
        MarketHistoryAggregator.resolveMonthlyRangeWindow(
          "2026-01",
          "2026-04",
          clock,
        ),
      ).toThrow(ValidationError);

      expect(() =>
        MarketHistoryAggregator.resolveMonthlyRangeWindow(
          "2026-02",
          "2026-01",
          clock,
        ),
      ).toThrow(ValidationError);
    });

    it("resuelve ventana anual con lookback desde diciembre del año anterior y valida tope 50 años y no futuros", () => {
      const clock = createFakeClock("2026-03-15");

      expect(
        MarketHistoryAggregator.resolveAnnualRangeWindow(2023, 2025, clock),
      ).toEqual({
        fromDate: "2022-12-01",
        toDate: "2025-12-31",
      });

      expect(
        MarketHistoryAggregator.resolveAnnualRangeWindow(2024, 2026, clock),
      ).toEqual({
        fromDate: "2023-12-01",
        toDate: "2026-03-15",
      });

      expect(() =>
        MarketHistoryAggregator.resolveAnnualRangeWindow(2025, 2027, clock),
      ).toThrow(ValidationError);

      expect(() =>
        MarketHistoryAggregator.resolveAnnualRangeWindow(1975, 2025, clock),
      ).toThrow(ValidationError);

      expect(() =>
        MarketHistoryAggregator.resolveAnnualRangeWindow(2025, 2024, clock),
      ).toThrow(ValidationError);
    });
  });

  describe("Agregación mensual (buildMonthlyRangePreview)", () => {
    it("selecciona estrictamente el último día hábil con cotización de cada mes (festivos/fines de semana), deriva % var. en BigInt y usa respaldo en BD", () => {
      const clock = createFakeClock("2026-03-18");

      const series: MarketDailySeries = {
        meta: {
          symbol: "VWCE.DE",
          shortName: "Vanguard FTSE All-World UCITS",
          exchangeName: "GER",
          currency: "eur",
        },
        quotes: [
          // Ancla 2025-12 (30 dic último hábil antes de fin de año)
          { date: "2025-12-29", closePrice: "99.5" },
          { date: "2025-12-30", closePrice: "100" },
          // 2026-01 (30 ene viernes; desordenado intencionalmente para probar máximo real)
          { date: "2026-01-30", closePrice: "105" },
          { date: "2026-01-15", closePrice: "101.25" },
          // 2026-02 ausente en Yahoo (para probar fallback en BD en 2026-03)
          // 2026-03 parcial (mes en curso hasta 2026-03-18)
          { date: "2026-03-16", closePrice: "110" },
          { date: "2026-03-18", closePrice: "115.5" },
          // Fecha posterior al Clock debe ignorarse
          { date: "2026-03-20", closePrice: "999" },
        ],
      };

      const existing = new Map<string, ExistingMonthlyRecord>([
        [
          "2026-01",
          { closePrice: "104.9", returnBps: 490, source: "manual" },
        ],
        [
          "2026-02",
          { closePrice: "110", returnBps: 476, source: "csv" },
        ],
      ]);

      const preview = MarketHistoryAggregator.buildMonthlyRangePreview({
        series,
        fromMonth: "2026-01",
        toMonth: "2026-03",
        clock,
        existingMonthlyByPeriod: existing,
      });

      expect(preview.meta).toEqual({
        symbol: "VWCE.DE",
        shortName: "Vanguard FTSE All-World UCITS",
        exchangeName: "GER",
        currency: "EUR",
        isNonEurCurrency: false,
      });
      expect(preview.totalCount).toBe(3);
      expect(preview.newCount).toBe(1);
      expect(preview.conflictCount).toBe(1);
      expect(preview.partialCount).toBe(1);
      expect(preview.rows).toHaveLength(3);

      // 2026-01: último hábil 2026-01-30, +5.00% (+500 bps), conflicto con BD (desmarcado por defecto)
      expect(preview.rows[0]).toEqual({
        period: "2026-01",
        lastTradingDate: "2026-01-30",
        closePrice: "105",
        returnBps: 500,
        isPartialPeriod: false,
        status: "conflict",
        hasConflict: true,
        existingClosePrice: "104.9",
        existingReturnBps: 490,
        existingSource: "manual",
        defaultSelected: false,
        selectable: true,
        message: null,
      });

      // 2026-02: sin datos en Yahoo -> no_data, no seleccionable, informa dato existente
      expect(preview.rows[1]).toMatchObject({
        period: "2026-02",
        lastTradingDate: null,
        closePrice: null,
        returnBps: null,
        status: "no_data",
        hasConflict: true,
        existingClosePrice: "110",
        existingReturnBps: 476,
        existingSource: "csv",
        defaultSelected: false,
        selectable: false,
      });

      // 2026-03: usa cierre de BD 2026-02 ("110") como ancla -> (115.5 - 110) / 110 = +5.00% (500 bps), mes parcial
      expect(preview.rows[2]).toEqual({
        period: "2026-03",
        lastTradingDate: "2026-03-18",
        closePrice: "115.5",
        returnBps: 500,
        isPartialPeriod: true,
        status: "new",
        hasConflict: false,
        existingClosePrice: null,
        existingReturnBps: null,
        existingSource: null,
        defaultSelected: true,
        selectable: true,
        message: "Mes en curso (datos parciales).",
      });
    });

    it("permite importar mes sin ancla previa (returnBps = null) y marca aviso no bloqueante si divisa != EUR", () => {
      const clock = createFakeClock("2026-03-15");

      const series: MarketDailySeries = {
        meta: {
          symbol: "^GSPC",
          shortName: "S&P 500",
          exchangeName: "SNP",
          currency: "usd",
        },
        quotes: [{ date: "2025-08-29", closePrice: "5648.4" }],
      };

      const preview = MarketHistoryAggregator.buildMonthlyRangePreview({
        series,
        fromMonth: "2025-08",
        toMonth: "2025-08",
        clock,
        existingMonthlyByPeriod: new Map(),
      });

      expect(preview.meta.currency).toBe("USD");
      expect(preview.meta.isNonEurCurrency).toBe(true);
      expect(preview.warnings.some((w) => w.includes("USD"))).toBe(true);
      expect(preview.rows[0]).toMatchObject({
        period: "2025-08",
        lastTradingDate: "2025-08-29",
        closePrice: "5648.4",
        returnBps: null,
        status: "new",
        selectable: true,
        defaultSelected: false, // desmarcado por defecto cuando divisa != EUR
      });
    });
  });

  describe("Agregación anual (buildAnnualRangePreview)", () => {
    it("calcula rentabilidades anuales en BigInt usando el último día hábil de Y-1 y Y, marca YTD y conflictos", () => {
      const clock = createFakeClock("2026-03-18");

      const series: MarketDailySeries = {
        meta: {
          symbol: "0P00000RQC.F",
          shortName: "Vanguard Global Stock EUR",
          exchangeName: "FRA",
          currency: "EUR",
        },
        quotes: [
          // 2023 ausente -> 2024 no tiene ancla Y-1 completa
          // 2024 cierre último hábil
          { date: "2024-12-27", closePrice: "198.5" },
          { date: "2024-12-30", closePrice: "200" },
          // 2025 cierre último hábil -> +12.50% (1250 bps)
          { date: "2025-12-30", closePrice: "225" },
          // 2026 YTD parcial -> -4.00% (-400 bps)
          { date: "2026-03-18", closePrice: "216" },
        ],
      };

      const existing = new Map<number, ExistingAnnualRecord>([
        [2025, { returnBps: 1240, source: "system_seed" }],
      ]);

      const preview = MarketHistoryAggregator.buildAnnualRangePreview({
        series,
        fromYear: 2024,
        toYear: 2026,
        clock,
        existingAnnualByYear: existing,
      });

      expect(preview.totalCount).toBe(3);
      expect(preview.newCount).toBe(1);
      expect(preview.conflictCount).toBe(1);
      expect(preview.partialCount).toBe(1);

      // 2024 sin cierre 2023 -> no_data / no seleccionable
      expect(preview.rows[0]).toMatchObject({
        period: "2024",
        lastTradingDate: "2024-12-30",
        closePrice: "200",
        returnBps: null,
        status: "no_data",
        selectable: false,
        defaultSelected: false,
      });

      // 2025 -> conflicto con system_seed -> desmarcado por defecto
      expect(preview.rows[1]).toEqual({
        period: "2025",
        lastTradingDate: "2025-12-30",
        closePrice: "225",
        returnBps: 1250,
        isPartialPeriod: false,
        status: "conflict",
        hasConflict: true,
        existingClosePrice: null,
        existingReturnBps: 1240,
        existingSource: "system_seed",
        defaultSelected: false,
        selectable: true,
        message: null,
      });

      // 2026 YTD -> seleccionable pero defaultSelected = false por seguridad
      expect(preview.rows[2]).toEqual({
        period: "2026",
        lastTradingDate: "2026-03-18",
        closePrice: "216",
        returnBps: -400,
        isPartialPeriod: true,
        status: "new",
        hasConflict: false,
        existingClosePrice: null,
        existingReturnBps: null,
        existingSource: null,
        defaultSelected: false,
        selectable: true,
        message: "Año en curso (YTD).",
      });
    });

    it("marca un año nuevo completo en EUR como defaultSelected = true", () => {
      const clock = createFakeClock("2026-03-18");
      const series: MarketDailySeries = {
        meta: {
          symbol: "VWCE.DE",
          shortName: "VWCE",
          exchangeName: "GER",
          currency: "EUR",
        },
        quotes: [
          { date: "2024-12-30", closePrice: "100" },
          { date: "2025-12-30", closePrice: "110.25" },
        ],
      };

      const preview = MarketHistoryAggregator.buildAnnualRangePreview({
        series,
        fromYear: 2025,
        toYear: 2025,
        clock,
        existingAnnualByYear: new Map(),
      });

      expect(preview.rows[0]).toMatchObject({
        period: "2025",
        returnBps: 1025,
        status: "new",
        selectable: true,
        defaultSelected: true,
        isPartialPeriod: false,
      });
    });
  });

  describe("Agregación de mes individual para lote (buildSingleMonthPreview)", () => {
    it("reutiliza exactamente la misma lógica mensual para un único yearMonth", () => {
      const clock = createFakeClock("2026-03-18");
      const series: MarketDailySeries = {
        meta: {
          symbol: "IWDA.AS",
          shortName: "iShares Core MSCI World",
          exchangeName: "AMS",
          currency: "EUR",
        },
        quotes: [
          { date: "2026-01-30", closePrice: "100" },
          { date: "2026-02-27", closePrice: "102.34" },
        ],
      };

      const single = MarketHistoryAggregator.buildSingleMonthPreview({
        series,
        yearMonth: "2026-02",
        clock,
        existingMonthlyByPeriod: new Map(),
      });

      expect(single.isPartialPeriod).toBe(false);
      expect(single.meta.currency).toBe("EUR");
      expect(single.row).toMatchObject({
        period: "2026-02",
        lastTradingDate: "2026-02-27",
        closePrice: "102.34",
        returnBps: 234,
        status: "new",
        selectable: true,
        defaultSelected: true,
      });
    });
  });
});
