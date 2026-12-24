import { describe, expect, it } from "vitest";
import {
  MarketDataGranularitySchema,
  MarketDataPreviewRowStatusSchema,
  MarketDataScopeSchema,
  ReturnSourceSchema,
} from "@/shared/contracts/enums.contract";
import {
  ApplyYahooMonthlyBatchInputSchema,
  ApplyYahooMonthlyBatchResponseSchema,
  ApplyYahooRangeInputSchema,
  ApplyYahooRangeResponseSchema,
  OptionalYahooTickerInputSchema,
  PreviewYahooMonthlyBatchInputSchema,
  PreviewYahooMonthlyBatchResponseSchema,
  PreviewYahooRangeInputSchema,
  PreviewYahooRangeResponseSchema,
  YahooTickerSchema,
} from "@/shared/contracts/market-data.contract";

const INSTRUMENT_ID = "11111111-1111-4111-8111-111111111111";

describe("Contratos Zod de Yahoo Finance Market Data (Spec 17 — S41)", () => {
  it("valida los enums de market data y ReturnSource con yahoo_finance", () => {
    expect(ReturnSourceSchema.options).toEqual([
      "manual",
      "csv",
      "system_seed",
      "yahoo_finance",
    ]);
    expect(MarketDataScopeSchema.options).toEqual(["analysis", "watchlist"]);
    expect(MarketDataGranularitySchema.options).toEqual(["monthly", "annual"]);
    expect(MarketDataPreviewRowStatusSchema.options).toEqual([
      "new",
      "conflict",
      "no_data",
      "error",
    ]);
  });

  describe("YahooTickerSchema y OptionalYahooTickerInputSchema (anti-SSRF)", () => {
    it("acepta tickers Yahoo válidos y los normaliza recortando y pasando a mayúsculas", () => {
      expect(YahooTickerSchema.parse("  vwce.de  ")).toBe("VWCE.DE");
      expect(YahooTickerSchema.parse("iwda.as")).toBe("IWDA.AS");
      expect(YahooTickerSchema.parse("0p00000rqc.f")).toBe("0P00000RQC.F");
      expect(YahooTickerSchema.parse("0P000185P2.F")).toBe("0P000185P2.F");
      expect(YahooTickerSchema.parse("^gspc")).toBe("^GSPC");
      expect(YahooTickerSchema.parse("brk-b")).toBe("BRK-B");
      expect(YahooTickerSchema.parse("eurusd=x")).toBe("EURUSD=X");
    });

    it("rechaza cadenas vacías, > 24 caracteres y caracteres peligrosos anti-SSRF", () => {
      const invalidTickers = [
        "",
        "   ",
        "A".repeat(25),
        "VWCE DE",
        "https://evil.com/vwce",
        "VWCE.DE/../../etc/passwd",
        "VWCE\\DE",
        "VWCE.DE?foo=bar",
        "VWCE.DE#anchor",
        "user@VWCE.DE",
        "VWCE:DE",
        "VWCE.DE\nX-Header: 1",
        "VWCE.DE\u0000",
        ".VWCE",
        "-VWCE",
        "=VWCE",
      ];

      for (const candidate of invalidTickers) {
        expect(
          YahooTickerSchema.safeParse(candidate).success,
          `Ticker inválido aceptado: ${JSON.stringify(candidate)}`,
        ).toBe(false);
      }
    });

    it("normaliza OptionalYahooTickerInputSchema diferenciando undefined, vacío/null y valor válido", () => {
      expect(OptionalYahooTickerInputSchema.parse(undefined)).toBeUndefined();
      expect(OptionalYahooTickerInputSchema.parse(null)).toBeNull();
      expect(OptionalYahooTickerInputSchema.parse("")).toBeNull();
      expect(OptionalYahooTickerInputSchema.parse("   ")).toBeNull();
      expect(OptionalYahooTickerInputSchema.parse("  vwce.de ")).toBe(
        "VWCE.DE",
      );
      expect(
        OptionalYahooTickerInputSchema.safeParse("https://evil.test").success,
      ).toBe(false);
    });
  });

  describe("Contratos de Histórico por Rango (Preview y Apply)", () => {
    it("valida PreviewYahooRangeInputSchema en modo mensual y anual", () => {
      const monthly = PreviewYahooRangeInputSchema.parse({
        scope: "analysis",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "  vwce.de ",
        granularity: "monthly",
        fromMonth: "2024-01",
        toMonth: "2025-12",
      });
      expect(monthly).toEqual({
        scope: "analysis",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "VWCE.DE",
        granularity: "monthly",
        fromMonth: "2024-01",
        toMonth: "2025-12",
      });

      expect(
        PreviewYahooRangeInputSchema.safeParse({
          scope: "analysis",
          instrumentId: INSTRUMENT_ID,
          yahooTicker: "VWCE.DE",
          granularity: "monthly",
          fromMonth: "2025-12",
          toMonth: "2024-01",
        }).success,
      ).toBe(false);

      const annual = PreviewYahooRangeInputSchema.parse({
        scope: "watchlist",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "^gspc",
        granularity: "annual",
        fromYear: 2015,
        toYear: 2025,
      });
      expect(annual.yahooTicker).toBe("^GSPC");

      expect(
        PreviewYahooRangeInputSchema.safeParse({
          scope: "watchlist",
          instrumentId: INSTRUMENT_ID,
          yahooTicker: "^GSPC",
          granularity: "annual",
          fromYear: 2025,
          toYear: 2024,
        }).success,
      ).toBe(false);

      expect(
        PreviewYahooRangeInputSchema.safeParse({
          scope: "watchlist",
          instrumentId: INSTRUMENT_ID,
          yahooTicker: "^GSPC",
          granularity: "annual",
          fromYear: 1975,
          toYear: 2025, // 51 años (> 50)
        }).success,
      ).toBe(false);
    });

    it("valida PreviewYahooRangeResponseSchema", () => {
      const response = PreviewYahooRangeResponseSchema.parse({
        scope: "analysis",
        instrumentId: INSTRUMENT_ID,
        instrumentName: "Vanguard FTSE All-World",
        granularity: "monthly",
        meta: {
          symbol: "VWCE.DE",
          shortName: "Vanguard FTSE All-World UCITS",
          exchangeName: "GER",
          currency: "EUR",
          isNonEurCurrency: false,
        },
        warnings: [],
        totalCount: 1,
        newCount: 1,
        conflictCount: 0,
        partialCount: 0,
        rows: [
          {
            period: "2025-11",
            lastTradingDate: "2025-11-28",
            closePrice: "136.42",
            returnBps: 215,
            isPartialPeriod: false,
            status: "new",
            hasConflict: false,
            existingClosePrice: null,
            existingReturnBps: null,
            existingSource: null,
            defaultSelected: true,
            selectable: true,
            message: null,
          },
        ],
      });
      expect(response.rows).toHaveLength(1);

      // Rechaza metadatos externos desproporcionados
      expect(
        PreviewYahooRangeResponseSchema.safeParse({
          ...response,
          meta: {
            ...response.meta,
            symbol: "A".repeat(33),
          },
        }).success,
      ).toBe(false);
      expect(
        PreviewYahooRangeResponseSchema.safeParse({
          ...response,
          meta: {
            ...response.meta,
            shortName: "X".repeat(121),
          },
        }).success,
      ).toBe(false);
      expect(
        PreviewYahooRangeResponseSchema.safeParse({
          ...response,
          meta: {
            ...response.meta,
            exchangeName: "E".repeat(41),
          },
        }).success,
      ).toBe(false);
      expect(
        PreviewYahooRangeResponseSchema.safeParse({
          ...response,
          meta: {
            ...response.meta,
            currency: "CURRENCY_TOO_LONG",
          },
        }).success,
      ).toBe(false);
    });

    it("valida ApplyYahooRangeInputSchema y ApplyYahooRangeResponseSchema", () => {
      const monthlyApply = ApplyYahooRangeInputSchema.parse({
        scope: "analysis",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "vwce.de",
        granularity: "monthly",
        entries: [
          { yearMonth: "2025-11", closePrice: "136.42", returnBps: null },
        ],
      });
      expect(monthlyApply.saveYahooTicker).toBe(true);
      expect(monthlyApply.replaceAll).toBe(false);
      expect(monthlyApply.yahooTicker).toBe("VWCE.DE");

      expect(
        ApplyYahooRangeInputSchema.safeParse({
          scope: "analysis",
          instrumentId: INSTRUMENT_ID,
          yahooTicker: "VWCE.DE",
          granularity: "monthly",
          entries: [
            { yearMonth: "2025-11", closePrice: null, returnBps: null },
          ],
        }).success,
      ).toBe(false);

      expect(
        ApplyYahooRangeInputSchema.safeParse({
          scope: "analysis",
          instrumentId: INSTRUMENT_ID,
          yahooTicker: "VWCE.DE",
          granularity: "annual",
          entries: [],
        }).success,
      ).toBe(false);

      const annualRes = ApplyYahooRangeResponseSchema.parse({
        scope: "watchlist",
        instrumentId: INSTRUMENT_ID,
        granularity: "annual",
        importedCount: 5,
        overwrittenCount: 1,
        tickerSaved: true,
      });
      expect(annualRes.importedCount).toBe(5);
    });
  });

  describe("Contratos de Actualización Mensual en Lote (Preview y Apply)", () => {
    it("valida PreviewYahooMonthlyBatchInputSchema y ResponseSchema", () => {
      const parsed = PreviewYahooMonthlyBatchInputSchema.parse({
        yearMonth: "2025-11",
        items: [
          {
            scope: "analysis",
            instrumentId: INSTRUMENT_ID,
            yahooTicker: "  vwce.de ",
          },
        ],
      });
      expect(parsed.items[0]?.yahooTicker).toBe("VWCE.DE");

      expect(
        PreviewYahooMonthlyBatchInputSchema.safeParse({
          yearMonth: "2025-11",
          items: [],
        }).success,
      ).toBe(false);

      const response = PreviewYahooMonthlyBatchResponseSchema.parse({
        yearMonth: "2025-11",
        isPartialPeriod: false,
        nonEurCount: 1,
        newCount: 1,
        conflictCount: 0,
        errorCount: 0,
        rows: [
          {
            scope: "watchlist",
            instrumentId: INSTRUMENT_ID,
            instrumentName: "S&P 500",
            instrumentIsin: null,
            yahooTicker: "^GSPC",
            tickerChanged: false,
            yearMonth: "2025-11",
            lastTradingDate: "2025-11-28",
            closePrice: "6032.38",
            returnBps: 573,
            currency: "USD",
            isNonEurCurrency: true,
            isPartialPeriod: false,
            status: "new",
            hasConflict: false,
            existingClosePrice: null,
            existingReturnBps: null,
            existingSource: null,
            defaultSelected: false,
            selectable: true,
            errorMessage: null,
          },
        ],
      });
      expect(response.nonEurCount).toBe(1);
    });

    it("valida ApplyYahooMonthlyBatchInputSchema y ResponseSchema", () => {
      const input = ApplyYahooMonthlyBatchInputSchema.parse({
        yearMonth: "2025-11",
        items: [
          {
            scope: "analysis",
            instrumentId: INSTRUMENT_ID,
            yahooTicker: "vwce.de",
            closePrice: "136.42",
            returnBps: 215,
          },
        ],
      });
      expect(input.saveYahooTickers).toBe(true);

      expect(
        ApplyYahooMonthlyBatchInputSchema.safeParse({
          yearMonth: "2025-11",
          items: [
            {
              scope: "analysis",
              instrumentId: INSTRUMENT_ID,
              yahooTicker: "VWCE.DE",
              closePrice: null,
              returnBps: null,
            },
          ],
        }).success,
      ).toBe(false);

      const res = ApplyYahooMonthlyBatchResponseSchema.parse({
        yearMonth: "2025-11",
        analysisImportedCount: 1,
        watchlistImportedCount: 0,
        overwrittenCount: 0,
        tickersSavedCount: 1,
      });
      expect(res.analysisImportedCount).toBe(1);
    });
  });
});
