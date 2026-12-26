import { describe, expect, it, vi } from "vitest";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import {
  YahooFinanceMarketDataProvider,
  type YahooFinanceClient,
  type YahooQuoteItemLike,
  type YahooSearchResponse,
} from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";

function createSearchOnlyClient(overrides: {
  readonly search?: YahooFinanceClient["search"];
  readonly quote?: YahooFinanceClient["quote"];
}): YahooFinanceClient {
  return {
    chart: vi.fn(),
    ...overrides,
  };
}

describe("YahooFinanceMarketDataProvider.searchSymbols (Spec 18 — S44)", () => {
  it("invoca search() con quotesCount=15 y newsCount=0, filtra tipos permitidos y enriquece divisas con 1 llamada batch quote() sobre top 8", async () => {
    const rawQuotes = [
      // Entidades inválidas a descartar
      {
        symbol: "NOYAHOO.DE",
        isYahooFinance: false,
        quoteType: "ETF",
        shortname: "Crunchbase Org",
        score: 99_999,
      },
      {
        symbol: "EURUSD=X",
        isYahooFinance: true,
        quoteType: "CURRENCY",
        shortname: "EUR/USD",
        score: 99_999,
      },
      {
        symbol: "ES=F",
        isYahooFinance: true,
        quoteType: "FUTURE",
        shortname: "E-Mini S&P 500",
        score: 99_999,
      },
      {
        symbol: "https://evil.test/x",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Malicious",
        score: 99_999,
      },
      // 10 candidatos válidos (6 prioritarios europeos + 4 US) -> quote() debe recibir máximo 8 priorizando los europeos
      {
        symbol: "vwce.de",
        isYahooFinance: true,
        quoteType: "ETF",
        longname: "  Vanguard FTSE All-World UCITS ETF (USD) Accumulating  ",
        exchange: "GER",
        exchDisp: "XETRA",
        score: 20_000,
      },
      {
        symbol: "VWCE.AS",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Vanguard FTSE All-World AMS",
        exchange: "AMS",
        exchDisp: "Amsterdam",
        score: 18_000,
      },
      {
        symbol: "VWCE.MI",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Vanguard FTSE All-World MIL",
        exchange: "MIL",
        exchDisp: "Milan",
        score: 17_000,
      },
      {
        symbol: "0P00000RQC.F",
        isYahooFinance: true,
        quoteType: "MUTUALFUND",
        longname: "Vanguard Global Stock Index EUR",
        exchange: "FRA",
        exchDisp: "Frankfurt",
        score: 16_000,
      },
      {
        symbol: "SAN.MC",
        isYahooFinance: true,
        quoteType: "EQUITY",
        shortname: "Banco Santander",
        exchange: "MCE",
        exchDisp: "Madrid",
        score: 15_000,
      },
      {
        symbol: "CAC.PA",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Lyxor CAC 40",
        exchange: "PAR",
        exchDisp: "Paris",
        score: 14_000,
      },
      {
        symbol: "VWRA.L",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Vanguard FTSE All-World USD",
        exchange: "LSE",
        exchDisp: "London",
        score: 50_000,
      },
      {
        symbol: "VT",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "Vanguard Total World Stock ETF",
        exchange: "PCX",
        exchDisp: "NYSEArca",
        score: 60_000,
      },
      {
        symbol: "SPY",
        isYahooFinance: true,
        quoteType: "ETF",
        shortname: "SPDR S&P 500",
        exchange: "PCX",
        exchDisp: "NYSEArca",
        score: 40_000,
      },
      {
        symbol: "^GSPC",
        isYahooFinance: true,
        quoteType: "INDEX",
        shortname: "S&P 500",
        exchange: "SNP",
        exchDisp: "SNP",
        score: 30_000,
      },
    ];

    const searchMock = vi
      .fn<NonNullable<YahooFinanceClient["search"]>>()
      .mockResolvedValue({ quotes: rawQuotes });
    const quoteMock = vi
      .fn<NonNullable<YahooFinanceClient["quote"]>>()
      .mockResolvedValue([
        { symbol: "VWCE.DE", currency: "eur" },
        { symbol: "VWCE.AS", currency: "EUR" },
        { symbol: "VWCE.MI", currency: "EUR" },
        { symbol: "0P00000RQC.F", currency: "EUR" },
        { symbol: "SAN.MC", currency: "EUR" },
        { symbol: "CAC.PA", currency: "EUR" },
        { symbol: "VWRA.L", currency: "USD" },
        { symbol: "VT", currency: "USD" },
      ]);

    const provider = new YahooFinanceMarketDataProvider({
      client: createSearchOnlyClient({ search: searchMock, quote: quoteMock }),
      searchTimeoutMs: 5_000,
    });

    const result = await provider.searchSymbols({ query: "  IE00BK5BQT80  " });

    expect(searchMock).toHaveBeenCalledTimes(1);
    const [calledQuery, calledOpts, calledModuleOpts] =
      searchMock.mock.calls[0] ?? [];
    expect(calledQuery).toBe("IE00BK5BQT80");
    expect(calledOpts).toEqual({ quotesCount: 15, newsCount: 0 });
    expect(calledModuleOpts?.fetchOptions?.signal).toBeInstanceOf(AbortSignal);

    expect(quoteMock).toHaveBeenCalledTimes(1);
    const [quotedSymbols, quoteModuleOpts] = quoteMock.mock.calls[0] ?? [];
    expect(quotedSymbols).toHaveLength(8);
    expect(quotedSymbols).toContain("VWCE.DE");
    expect(quotedSymbols).toContain("VWRA.L");
    expect(quotedSymbols).not.toContain("SPY");
    expect(quotedSymbols).not.toContain("^GSPC");
    expect(quoteModuleOpts?.fetchOptions?.signal).toBeInstanceOf(AbortSignal);

    expect(result.query).toBe("IE00BK5BQT80");
    expect(result.currencyEnriched).toBe(true);
    expect(result.candidates).toHaveLength(10);

    const vwce = result.candidates.find((c) => c.symbol === "VWCE.DE");
    expect(vwce?.currency).toBe("EUR");
    expect(vwce?.name).toBe(
      "Vanguard FTSE All-World UCITS ETF (USD) Accumulating",
    );
    const spy = result.candidates.find((c) => c.symbol === "SPY");
    expect(spy?.currency).toBeNull();
  });

  it("degrada silenciosamente a currency=null y currencyEnriched=false cuando falla la llamada batch quote()", async () => {
    const searchMock = vi
      .fn<NonNullable<YahooFinanceClient["search"]>>()
      .mockResolvedValue({
        quotes: [
          {
            symbol: "VWCE.DE",
            isYahooFinance: true,
            quoteType: "ETF",
            shortname: "Vanguard FTSE All-World",
            exchange: "GER",
            exchDisp: "XETRA",
            score: 20_000,
          },
        ],
      });
    const quoteMock = vi
      .fn<NonNullable<YahooFinanceClient["quote"]>>()
      .mockRejectedValue(Object.assign(new Error("HTTP 429"), { status: 429 }));

    const provider = new YahooFinanceMarketDataProvider({
      client: createSearchOnlyClient({ search: searchMock, quote: quoteMock }),
    });

    const result = await provider.searchSymbols({ query: "IE00BK5BQT80" });

    expect(result.currencyEnriched).toBe(false);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.symbol).toBe("VWCE.DE");
    expect(result.candidates[0]?.currency).toBeNull();
  });

  it("no llama a quote() cuando search() no devuelve candidatos válidos", async () => {
    const searchMock = vi
      .fn<NonNullable<YahooFinanceClient["search"]>>()
      .mockResolvedValue({ quotes: [] });
    const quoteMock = vi
      .fn<NonNullable<YahooFinanceClient["quote"]>>()
      .mockResolvedValue([] as YahooQuoteItemLike[]);

    const provider = new YahooFinanceMarketDataProvider({
      client: createSearchOnlyClient({ search: searchMock, quote: quoteMock }),
    });

    const result = await provider.searchSymbols({ query: "INEXISTENTE999" });

    expect(result).toEqual({
      query: "INEXISTENTE999",
      currencyEnriched: true,
      candidates: [],
    });
    expect(quoteMock).not.toHaveBeenCalled();
  });

  it("rechaza consultas inválidas con ValidationError sin invocar al cliente", async () => {
    const searchMock = vi.fn<NonNullable<YahooFinanceClient["search"]>>();
    const provider = new YahooFinanceMarketDataProvider({
      client: createSearchOnlyClient({ search: searchMock }),
    });

    await expect(
      provider.searchSymbols({ query: "https://evil.com/search" }),
    ).rejects.toThrow(ValidationError);
    await expect(provider.searchSymbols({ query: "A" })).rejects.toThrow(
      ValidationError,
    );
    expect(searchMock).not.toHaveBeenCalled();
  });

  it("mapea timeout (504), rate limit (429) y error de red (502) en search() sin filtrar URLs ni stack", async () => {
    const hangingSearch = vi
      .fn<NonNullable<YahooFinanceClient["search"]>>()
      .mockImplementation(
        () => new Promise<YahooSearchResponse>(() => undefined),
      );
    const timeoutProvider = new YahooFinanceMarketDataProvider({
      client: createSearchOnlyClient({ search: hangingSearch }),
      searchTimeoutMs: 25,
    });

    await expect(
      timeoutProvider.searchSymbols({ query: "Vanguard" }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ExternalMarketDataError);
      const err = error as ExternalMarketDataError;
      expect(err.code).toBe("MARKET_DATA_TIMEOUT");
      expect(err.httpStatus).toBe(504);
      return true;
    });

    const errorCases = [
      {
        rawError: Object.assign(
          new Error("429 Too Many Requests cookie=secret123"),
          { status: 429 },
        ),
        expectedCode: "MARKET_DATA_RATE_LIMITED",
        expectedStatus: 429,
      },
      {
        rawError: new Error("ECONNRESET https://query1.finance.yahoo.com"),
        expectedCode: "MARKET_DATA_UNAVAILABLE",
        expectedStatus: 502,
      },
    ] as const;

    for (const errCase of errorCases) {
      const failingSearch = vi
        .fn<NonNullable<YahooFinanceClient["search"]>>()
        .mockRejectedValue(errCase.rawError);
      const provider = new YahooFinanceMarketDataProvider({
        client: createSearchOnlyClient({ search: failingSearch }),
      });

      await expect(
        provider.searchSymbols({ query: "Vanguard" }),
      ).rejects.toSatisfy((error: unknown) => {
        expect(error).toBeInstanceOf(ExternalMarketDataError);
        const err = error as ExternalMarketDataError;
        expect(err.code).toBe(errCase.expectedCode);
        expect(err.httpStatus).toBe(errCase.expectedStatus);
        expect(err.message).not.toContain("https://");
        expect(err.message).not.toContain("cookie");
        return true;
      });
    }
  });
});

describe("FakeMarketDataProvider.searchSymbols (Spec 18 — S44)", () => {
  it("resuelve fixtures deterministas por ISIN y por nombre, registra llamadas y soporta overrides/errores", async () => {
    const fake = new FakeMarketDataProvider({
      searchErrorsByQuery: {
        RATE_LIMIT_TEST: new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Límite simulado",
          429,
        ),
      },
    });

    const vwce = await fake.searchSymbols({ query: "IE00BK5BQT80" });
    expect(vwce.currencyEnriched).toBe(true);
    expect(vwce.candidates.map((c) => c.symbol)).toEqual(
      expect.arrayContaining(["VWCE.DE", "VWCE.MI", "VWCE.AS", "VWRA.L"]),
    );

    const vanguardFund = await fake.searchSymbols({ query: "IE00B03HD191" });
    expect(vanguardFund.candidates.map((c) => c.symbol)).toContain(
      "0P00000RQC.F",
    );

    const iwda = await fake.searchSymbols({ query: "ie00b4l5y983" });
    expect(iwda.candidates.map((c) => c.symbol)).toEqual(
      expect.arrayContaining(["IWDA.AS", "EUNL.DE", "SWDA.L"]),
    );

    const byName = await fake.searchSymbols({ query: "S&P 500" });
    expect(byName.candidates.map((c) => c.symbol)).toEqual(
      expect.arrayContaining(["^GSPC", "SPY"]),
    );

    await expect(
      fake.searchSymbols({ query: "RATE_LIMIT_TEST" }),
    ).rejects.toMatchObject({
      code: "MARKET_DATA_RATE_LIMITED",
      httpStatus: 429,
    });

    await expect(
      fake.searchSymbols({ query: "https://evil.com" }),
    ).rejects.toThrow(ValidationError);

    expect(fake.searchCalls).toHaveLength(5);
  });
});
