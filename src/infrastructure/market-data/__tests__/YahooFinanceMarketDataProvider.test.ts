import { describe, expect, it, vi } from "vitest";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import {
  YahooFinanceMarketDataProvider,
  type YahooChartClient,
  type YahooChartResponse,
} from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import { YahooSymbolMetaSchema } from "@/shared/contracts/market-data.contract";

describe("YahooFinanceMarketDataProvider (Spec 17 — S41)", () => {
  it("invoca chart() con interval='1d', prioriza adjclose con fallback a close, descarta puntos inválidos y normaliza precios <= 6 decimales", async () => {
    const chartMock = vi.fn<YahooChartClient["chart"]>().mockResolvedValue({
      meta: {
        symbol: "vwce.de",
        shortName: "  Vanguard FTSE All-World UCITS  ",
        exchangeName: "GER",
        currency: "eur",
      },
      quotes: [
        {
          date: new Date("2025-11-26T08:00:00.000Z"),
          close: 135.1,
          adjclose: 136.4200000001,
        },
        {
          date: new Date("2025-11-27T08:00:00.000Z"),
          close: 48.912,
          adjclose: null,
        },
        {
          date: new Date("2025-11-28T08:00:00.000Z"),
          close: 100.0,
          adjclose: 0.000125,
        },
        {
          date: new Date("2025-11-29T08:00:00.000Z"),
          close: 100.0,
          adjclose: undefined,
        },
        // Puntos inválidos a descartar
        {
          date: new Date("2025-11-25T08:00:00.000Z"),
          close: null,
          adjclose: null,
        },
        {
          date: new Date("2025-11-24T08:00:00.000Z"),
          close: -5,
          adjclose: 0,
        },
        {
          date: new Date("2025-11-23T08:00:00.000Z"),
          close: Number.NaN,
          adjclose: Number.POSITIVE_INFINITY,
        },
        {
          date: new Date("2025-11-22T08:00:00.000Z"),
          close: 0.0000001,
          adjclose: null,
        },
      ],
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
      timeoutMs: 5_000,
    });

    const result = await provider.fetchDailySeries({
      symbol: "  vwce.de ",
      fromDate: "2025-11-01",
      toDate: "2025-11-30",
    });

    expect(chartMock).toHaveBeenCalledTimes(1);
    const [calledSymbol, calledOptions, calledModuleOptions] =
      chartMock.mock.calls[0] ?? [];
    expect(calledSymbol).toBe("VWCE.DE");
    expect(calledOptions).toEqual({
      period1: new Date("2025-11-01T00:00:00.000Z"),
      period2: new Date("2025-12-01T00:00:00.000Z"),
      interval: "1d",
    });
    expect(calledModuleOptions?.fetchOptions?.signal).toBeInstanceOf(
      AbortSignal,
    );

    expect(result.meta).toEqual({
      symbol: "VWCE.DE",
      shortName: "Vanguard FTSE All-World UCITS",
      exchangeName: "GER",
      currency: "EUR",
    });

    expect(result.quotes).toEqual([
      { date: "2025-11-26", closePrice: "136.42" },
      { date: "2025-11-27", closePrice: "48.912" },
      { date: "2025-11-28", closePrice: "0.000125" },
      { date: "2025-11-29", closePrice: "100" },
    ]);

    for (const q of result.quotes) {
      expect(ClosePriceTextSchema.safeParse(q.closePrice).success).toBe(true);
    }
  });

  it("trunca de forma segura metadatos externos sobredimensionados para cumplir YahooSymbolMetaSchema", async () => {
    const chartMock = vi.fn<YahooChartClient["chart"]>().mockResolvedValue({
      meta: {
        symbol: "X".repeat(80),
        shortName: `  ${"N".repeat(200)}  `,
        exchangeName: "E".repeat(90),
        currency: "usd_long_currency",
      },
      quotes: [{ date: new Date("2025-11-28T08:00:00.000Z"), adjclose: 100 }],
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
    });

    const result = await provider.fetchDailySeries({
      symbol: "VWCE.DE",
      fromDate: "2025-11-01",
      toDate: "2025-11-30",
    });

    expect(result.meta.symbol).toHaveLength(32);
    expect(result.meta.shortName).toHaveLength(120);
    expect(result.meta.exchangeName).toHaveLength(40);
    expect(result.meta.currency).toHaveLength(12);
    expect(
      YahooSymbolMetaSchema.safeParse({
        ...result.meta,
        isNonEurCurrency: result.meta.currency !== "EUR",
      }).success,
    ).toBe(true);
  });

  it("rechaza tickers inválidos anti-SSRF con ValidationError sin invocar al cliente externo", async () => {
    const chartMock = vi.fn<YahooChartClient["chart"]>();
    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
    });

    await expect(
      provider.fetchDailySeries({
        symbol: "https://evil.com/vwce",
        fromDate: "2025-01-01",
        toDate: "2025-12-31",
      }),
    ).rejects.toThrow(ValidationError);

    expect(chartMock).not.toHaveBeenCalled();
  });

  it("mapea timeout a ExternalMarketDataError(MARKET_DATA_TIMEOUT, 504)", async () => {
    const chartMock = vi
      .fn<YahooChartClient["chart"]>()
      .mockImplementation(
        () => new Promise<YahooChartResponse>(() => undefined),
      );

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
      timeoutMs: 25,
    });

    await expect(
      provider.fetchDailySeries({
        symbol: "VWCE.DE",
        fromDate: "2025-01-01",
        toDate: "2025-01-31",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ExternalMarketDataError);
      const err = error as ExternalMarketDataError;
      expect(err.code).toBe("MARKET_DATA_TIMEOUT");
      expect(err.httpStatus).toBe(504);
      return true;
    });
  });

  it("mapea 404/delisted, 429 rate limit y errores genéricos 502 sin filtrar URLs, cookies ni stack traces", async () => {
    const cases: Array<{
      readonly rawError: Error & { code?: number; status?: number };
      readonly expectedCode:
        | "MARKET_DATA_NOT_FOUND"
        | "MARKET_DATA_RATE_LIMITED"
        | "MARKET_DATA_UNAVAILABLE";
      readonly expectedStatus: 404 | 429 | 502;
    }> = [
      {
        rawError: new Error(
          "No data found, symbol may be delisted for https://query1.finance.yahoo.com/v8/finance/chart/BAD.XX",
        ),
        expectedCode: "MARKET_DATA_NOT_FOUND",
        expectedStatus: 404,
      },
      {
        rawError: Object.assign(
          new Error("HTTP 429 Too Many Requests; cookie=secret123"),
          { status: 429 },
        ),
        expectedCode: "MARKET_DATA_RATE_LIMITED",
        expectedStatus: 429,
      },
      {
        rawError: new Error(
          "ECONNRESET https://query2.finance.yahoo.com cookie=session_secret",
        ),
        expectedCode: "MARKET_DATA_UNAVAILABLE",
        expectedStatus: 502,
      },
    ];

    for (const testCase of cases) {
      const chartMock = vi
        .fn<YahooChartClient["chart"]>()
        .mockRejectedValue(testCase.rawError);
      const provider = new YahooFinanceMarketDataProvider({
        client: { chart: chartMock },
      });

      await expect(
        provider.fetchDailySeries({
          symbol: "BAD.XX",
          fromDate: "2025-01-01",
          toDate: "2025-01-31",
        }),
      ).rejects.toSatisfy((error: unknown) => {
        expect(error).toBeInstanceOf(ExternalMarketDataError);
        const err = error as ExternalMarketDataError;
        expect(err.code).toBe(testCase.expectedCode);
        expect(err.httpStatus).toBe(testCase.expectedStatus);
        expect(err.message).not.toContain("https://");
        expect(err.message).not.toContain("cookie");
        expect(err.message).not.toContain("secret");
        expect(JSON.stringify(err.details ?? {})).not.toContain("https://");
        expect(JSON.stringify(err.details ?? {})).not.toContain("cookie");
        return true;
      });
    }
  });
});

describe("FakeMarketDataProvider (Spec 17 — S41)", () => {
  it("devuelve fixtures deterministas filtradas por [fromDate, toDate], registra llamadas y soporta overrides y errores simulados", async () => {
    const fake = new FakeMarketDataProvider({
      errorsBySymbol: {
        "RATE.LIMIT": new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Límite alcanzado",
          429,
          { symbol: "RATE.LIMIT" },
        ),
      },
      seriesBySymbol: {
        "CUSTOM.DE": {
          meta: {
            symbol: "CUSTOM.DE",
            shortName: "Custom ETF",
            exchangeName: "GER",
            currency: "EUR",
          },
          quotes: [
            { date: "2025-10-31", closePrice: "50" },
            { date: "2025-11-28", closePrice: "52.5" },
            { date: "2025-12-30", closePrice: "55" },
          ],
        },
      },
    });

    const vwce = await fake.fetchDailySeries({
      symbol: "vwce.de",
      fromDate: "2025-01-01",
      toDate: "2025-12-31",
    });
    expect(vwce.meta.symbol).toBe("VWCE.DE");
    expect(vwce.meta.currency).toBe("EUR");
    expect(vwce.quotes.length).toBeGreaterThan(0);
    expect(
      vwce.quotes.every(
        (q) => q.date >= "2025-01-01" && q.date <= "2025-12-31",
      ),
    ).toBe(true);

    const sp500 = await fake.fetchDailySeries({
      symbol: "^GSPC",
      fromDate: "2025-01-01",
      toDate: "2025-12-31",
    });
    expect(sp500.meta.currency).toBe("USD");
    expect(sp500.quotes.length).toBeGreaterThan(0);

    const custom = await fake.fetchDailySeries({
      symbol: "CUSTOM.DE",
      fromDate: "2025-11-01",
      toDate: "2025-11-30",
    });
    expect(custom.quotes).toEqual([{ date: "2025-11-28", closePrice: "52.5" }]);

    await expect(
      fake.fetchDailySeries({
        symbol: "RATE.LIMIT",
        fromDate: "2025-01-01",
        toDate: "2025-01-31",
      }),
    ).rejects.toMatchObject({
      code: "MARKET_DATA_RATE_LIMITED",
      httpStatus: 429,
    });

    await expect(
      fake.fetchDailySeries({
        symbol: "UNKNOWN.XX",
        fromDate: "2025-01-01",
        toDate: "2025-01-31",
      }),
    ).rejects.toMatchObject({
      code: "MARKET_DATA_NOT_FOUND",
      httpStatus: 404,
    });

    expect(fake.calls).toHaveLength(5);
  });

  it("fetchFullMarketHistory en YahooFinanceMarketDataProvider realiza una única llamada chart() con events='div|split' devolviendo quotes, dividends y splits", async () => {
    const chartMock = vi.fn<YahooChartClient["chart"]>().mockResolvedValue({
      meta: {
        symbol: "vusa.as",
        shortName: "Vanguard S&P 500 UCITS ETF Dist",
        exchangeName: "AMS",
        currency: "eur",
      },
      quotes: [
        {
          date: new Date("2025-03-19T08:00:00.000Z"),
          close: 95.1,
          adjclose: 94.85,
        },
        {
          date: new Date("2025-03-20T08:00:00.000Z"),
          close: 96.25,
          adjclose: 96.0,
        },
      ],
      events: {
        dividends: [
          { date: new Date("2025-03-20T08:00:00.000Z"), amount: 0.348 },
          { date: new Date("2024-12-12T08:00:00.000Z"), amount: 0.355 },
        ],
        splits: [
          {
            date: new Date("2025-03-15T08:00:00.000Z"),
            numerator: 2,
            denominator: 1,
            splitRatio: "2:1",
          },
        ],
      },
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
      timeoutMs: 5_000,
    });

    const result = await provider.fetchFullMarketHistory({
      symbol: " vusa.as ",
      fromDate: "2025-01-01",
      toDate: "2025-12-31",
    });

    expect(chartMock).toHaveBeenCalledTimes(1);
    const [calledSymbol, calledOptions, calledModuleOptions] =
      chartMock.mock.calls[0] ?? [];
    expect(calledSymbol).toBe("VUSA.AS");
    expect(calledOptions).toEqual({
      period1: new Date("2025-01-01T00:00:00.000Z"),
      period2: new Date("2026-01-01T00:00:00.000Z"),
      interval: "1d",
      events: "div|split",
    });
    expect(calledModuleOptions?.fetchOptions?.signal).toBeInstanceOf(
      AbortSignal,
    );
    expect(result).toEqual({
      meta: {
        symbol: "VUSA.AS",
        shortName: "Vanguard S&P 500 UCITS ETF Dist",
        exchangeName: "AMS",
        currency: "EUR",
      },
      fromDate: "2025-01-01",
      toDate: "2025-12-31",
      quotes: [
        { date: "2025-03-19", closePrice: "94.85" },
        { date: "2025-03-20", closePrice: "96" },
      ],
      dividends: [{ date: "2025-03-20", amount: "0.348" }],
      splits: [
        { date: "2025-03-15", numerator: 2, denominator: 1, splitRatio: "2:1" },
      ],
    });

    await expect(
      provider.fetchFullMarketHistory({
        symbol: "https://evil.example/vusa",
        fromDate: "2025-01-01",
        toDate: "2025-12-31",
      }),
    ).rejects.toThrow(ValidationError);
    expect(chartMock).toHaveBeenCalledTimes(1);
  });

  it("FakeMarketDataProvider.fetchFullMarketHistory filtra quotes, dividends y splits por rango y soporta fondo RF 0P0000BONO.F", async () => {
    const fake = new FakeMarketDataProvider();

    const vusa = await fake.fetchFullMarketHistory({
      symbol: "vusa.as",
      fromDate: "2022-01-01",
      toDate: "2025-12-31",
    });
    expect(vusa.meta.symbol).toBe("VUSA.AS");
    expect(vusa.fromDate).toBe("2022-01-01");
    expect(vusa.toDate).toBe("2025-12-31");
    expect(vusa.quotes.length).toBeGreaterThan(0);
    expect(vusa.dividends.length).toBeGreaterThan(0);
    expect(vusa.splits).toHaveLength(1);
    expect(
      vusa.quotes.every((q) => q.date >= "2022-01-01" && q.date <= "2025-12-31"),
    ).toBe(true);

    const bond = await fake.fetchFullMarketHistory({
      symbol: "0P0000BONO.F",
      fromDate: "2025-01-01",
      toDate: "2025-12-31",
    });
    expect(bond.meta.currency).toBe("EUR");
    expect(bond.quotes.length).toBeGreaterThan(0);
    expect(bond.dividends).toEqual([]);
    expect(bond.splits).toEqual([]);
    expect(fake.fullHistoryCalls).toHaveLength(2);
  });
});
