import { describe, expect, it, vi } from "vitest";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import {
  YahooFinanceMarketDataProvider,
  type YahooFinanceClient,
} from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

describe("YahooFinanceMarketDataProvider — Enriquecimiento, X-Ray, Dividendos/Splits y priceMode raw (Spec 19 — S49)", () => {
  it("fetchDailySeries con priceMode='raw' prioriza close sobre adjclose (con fallback a adjclose si close es null)", async () => {
    const chartMock = vi.fn<YahooFinanceClient["chart"]>().mockResolvedValue({
      meta: { symbol: "VWCE.DE", currency: "EUR" },
      quotes: [
        {
          date: new Date("2026-11-27T08:00:00.000Z"),
          close: 136.42,
          adjclose: 131.85,
        },
        {
          date: new Date("2026-11-30T08:00:00.000Z"),
          close: null,
          adjclose: 137.1,
        },
      ],
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
    });

    const rawSeries = await provider.fetchDailySeries({
      symbol: "VWCE.DE",
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
      priceMode: "raw",
    });

    expect(rawSeries.quotes).toEqual([
      { date: "2026-11-27", closePrice: "136.42" },
      { date: "2026-11-30", closePrice: "137.1" },
    ]);
  });

  it("fetchInstrumentSummary extrae ficha enriquecida y X-Ray completos convirtiendo numéricos en el borde", async () => {
    const quoteSummaryMock = vi.fn().mockResolvedValue({
      price: {
        shortName: "  Vanguard FTSE All-World UCITS ETF  ",
        currency: "eur",
      },
      fundProfile: {
        family: "  Vanguard  ",
        categoryName: "  Global Large-Cap Blend Equity  ",
        feesExpensesInvestment: {
          annualReportExpenseRatio: 0.0022,
          totalNetAssets: 29_450_400_000,
        },
      },
      summaryDetail: {
        currency: "EUR",
        totalAssets: 29_450_400_000,
        yield: 0.0165,
        trailingPE: 20.5,
      },
      summaryProfile: {
        longBusinessSummary: "ETF global\u0000 de acumulación\u0007 sobre FTSE All-World.",
      },
      topHoldings: {
        stockPosition: 0.984,
        bondPosition: 0.0,
        cashPosition: 0.012,
        otherPosition: 0.002,
        preferredPosition: 0.001,
        convertiblePosition: 0.001,
        equityHoldings: {
          priceToEarnings: 21.454,
          priceToBook: 3.204,
          priceToEarningsCat: 20.1,
          priceToBookCat: 2.95,
        },
        sectorWeightings: [
          { healthcare: 0.112 },
          { technology: 0.245 },
          { financial_services: 0.158 },
          { unknown_sector: 0.05 },
          { energy: 0 },
        ],
        holdings: [
          { symbol: "msft", holdingName: "Microsoft Corp.", holdingPercent: 0.038 },
          { symbol: "aapl", holdingName: "Apple Inc.", holdingPercent: 0.0425 },
          { symbol: "", holdingName: "Cash & Equivalents", holdingPercent: 0.005 },
          { symbol: "BAD", holdingName: "Zero Weight", holdingPercent: 0 },
        ],
      },
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: {
        chart: vi.fn(),
        quoteSummary: quoteSummaryMock,
      },
    });

    const summary = await provider.fetchInstrumentSummary({ symbol: " vwce.de " });

    expect(quoteSummaryMock).toHaveBeenCalledTimes(1);
    expect(summary.symbol).toBe("VWCE.DE");
    expect(summary.profile).toEqual({
      shortName: "Vanguard FTSE All-World UCITS ETF",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Global Large-Cap Blend Equity",
      terBps: 22,
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      description: "ETF global de acumulación sobre FTSE All-World.",
    });
    expect(summary.xray).toEqual({
      stockBps: 9840,
      bondBps: 0,
      cashBps: 120,
      otherBps: 40,
      peHundredths: 2145,
      pbHundredths: 320,
      peCategoryHundredths: 2010,
      pbCategoryHundredths: 295,
      sectorWeights: [
        { sector: "technology", weightBps: 2450 },
        { sector: "financial_services", weightBps: 1580 },
        { sector: "healthcare", weightBps: 1120 },
      ],
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 425 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 380 },
        { symbol: null, name: "Cash & Equivalents", weightBps: 50 },
      ],
    });
  });

  it("fetchInstrumentSummary degrada elegantemente ante fondos UCITS parciales/vacíos y trunca descripciones > 2000 chars", async () => {
    const longText = "A".repeat(2500);
    const quoteSummaryMock = vi.fn().mockResolvedValue({
      fundProfile: { family: "Vanguard", categoryName: null },
      fundPerformance: { fundCategoryName: "Renta Variable Global" },
      assetProfile: { longBusinessSummary: longText },
      summaryDetail: { currency: "EUR", trailingPE: -5 },
      defaultKeyStatistics: { priceToBook: 0 },
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: {
        chart: vi.fn(),
        quoteSummary: quoteSummaryMock,
      },
    });

    const summary = await provider.fetchInstrumentSummary({
      symbol: "0P00000RQC.F",
    });

    expect(summary.profile.category).toBe("Renta Variable Global");
    expect(summary.profile.description).toHaveLength(2000);
    expect(summary.xray.stockBps).toBeNull();
    expect(summary.xray.peHundredths).toBeNull();
    expect(summary.xray.pbHundredths).toBeNull();
    expect(summary.xray.topHoldings).toEqual([]);
    expect(summary.xray.sectorWeights).toEqual([]);
  });

  it("fetchDividendAndSplitEvents consulta chart() con events='div|split', normaliza decimales exactos y valida errores y rangos", async () => {
    const chartMock = vi.fn<YahooFinanceClient["chart"]>().mockResolvedValue({
      meta: {
        symbol: "VUSA.AS",
        shortName: "Vanguard S&P 500 UCITS ETF Dist",
        exchangeName: "AMS",
        currency: "EUR",
      },
      quotes: [],
      events: {
        dividends: [
          { date: new Date("2025-09-18T08:00:00.000Z"), amount: 0.3125 },
          { date: new Date("2025-03-20T08:00:00.000Z"), amount: 0.2850000001 },
          { date: new Date("2019-12-20T08:00:00.000Z"), amount: 0.2 }, // fuera de rango
          { date: new Date("2025-06-18T08:00:00.000Z"), amount: 0 }, // descartado
        ],
        splits: [
          {
            date: new Date("2022-06-06T08:00:00.000Z"),
            numerator: 2,
            denominator: 1,
            splitRatio: "2:1",
          },
        ],
      },
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: chartMock },
    });

    const result = await provider.fetchDividendAndSplitEvents({
      symbol: "vusa.as",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
    });

    const [calledSymbol, calledOptions] = chartMock.mock.calls[0] ?? [];
    expect(calledSymbol).toBe("VUSA.AS");
    expect(calledOptions?.events).toBe("div|split");
    expect(result.meta.currency).toBe("EUR");
    expect(result.dividends).toEqual([
      { date: "2025-03-20", amount: "0.285" },
      { date: "2025-09-18", amount: "0.3125" },
    ]);
    for (const div of result.dividends) {
      expect(ClosePriceTextSchema.safeParse(div.amount).success).toBe(true);
    }
    expect(result.splits).toEqual([
      { date: "2022-06-06", numerator: 2, denominator: 1, splitRatio: "2:1" },
    ]);

    // Rango > 30 años -> ValidationError sin llamar al cliente
    await expect(
      provider.fetchDividendAndSplitEvents({
        symbol: "VUSA.AS",
        fromDate: "1990-01-01",
        toDate: "2026-11-15",
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("mapea errores de quoteSummary y events a ExternalMarketDataError (404/429/504/502) sin filtrar detalles internos", async () => {
    const provider404 = new YahooFinanceMarketDataProvider({
      client: {
        chart: vi.fn(),
        quoteSummary: vi
          .fn()
          .mockRejectedValue(
            new Error("No data found https://query2.finance.yahoo.com cookie=secret"),
          ),
      },
    });

    await expect(
      provider404.fetchInstrumentSummary({ symbol: "BAD.XX" }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ExternalMarketDataError);
      const err = error as ExternalMarketDataError;
      expect(err.code).toBe("MARKET_DATA_NOT_FOUND");
      expect(err.httpStatus).toBe(404);
      expect(err.message).not.toContain("https://");
      expect(err.message).not.toContain("cookie");
      return true;
    });

    const provider429 = new YahooFinanceMarketDataProvider({
      client: {
        chart: vi
          .fn()
          .mockRejectedValue(Object.assign(new Error("Too Many Requests"), { status: 429 })),
      },
    });

    await expect(
      provider429.fetchDividendAndSplitEvents({
        symbol: "VUSA.AS",
        fromDate: "2020-01-01",
        toDate: "2026-11-15",
      }),
    ).rejects.toMatchObject({
      code: "MARKET_DATA_RATE_LIMITED",
      httpStatus: 429,
    });
  });

  it("FakeMarketDataProvider expone fixtures deterministas de enriquecimiento, X-Ray (full/partial/UCITS vacío), dividendos/splits y priceMode raw", async () => {
    const fake = new FakeMarketDataProvider();

    const vwce = await fake.fetchInstrumentSummary({ symbol: "VWCE.DE" });
    const iwda = await fake.fetchInstrumentSummary({ symbol: "IWDA.AS" });
    const ucits = await fake.fetchInstrumentSummary({ symbol: "0P00000RQC.F" });
    const partial = await fake.fetchInstrumentSummary({ symbol: "EUNL.DE" });

    expect(vwce.xray.topHoldings.length).toBeGreaterThanOrEqual(8);
    expect(iwda.xray.topHoldings.length).toBeGreaterThanOrEqual(8);
    // Solapamiento real entre VWCE.DE e IWDA.AS
    const vwceSymbols = new Set(vwce.xray.topHoldings.map((h) => h.symbol));
    const overlapCount = iwda.xray.topHoldings.filter((h) =>
      vwceSymbols.has(h.symbol),
    ).length;
    expect(overlapCount).toBeGreaterThanOrEqual(5);

    // Fondo UCITS sin desglose X-Ray
    expect(ucits.xray.topHoldings).toEqual([]);
    expect(ucits.xray.sectorWeights).toEqual([]);
    expect(ucits.profile.assetManager).toBe("Vanguard");

    // ETF parcial (sectores/valoración sin Top 10)
    expect(partial.xray.sectorWeights.length).toBeGreaterThan(0);
    expect(partial.xray.topHoldings).toEqual([]);

    // Dividendos y splits en VUSA.AS (EUR) y SPY (USD)
    const vusaDivs = await fake.fetchDividendAndSplitEvents({
      symbol: "VUSA.AS",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
    });
    expect(vusaDivs.meta.currency).toBe("EUR");
    expect(vusaDivs.dividends.length).toBeGreaterThanOrEqual(12);
    expect(vusaDivs.splits.length).toBeGreaterThanOrEqual(1);

    const spyDivs = await fake.fetchDividendAndSplitEvents({
      symbol: "SPY",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
    });
    expect(spyDivs.meta.currency).toBe("USD");
    expect(spyDivs.dividends.length).toBeGreaterThan(0);

    // Serie raw registrada en calls
    const rawSeries = await fake.fetchDailySeries({
      symbol: "VWCE.DE",
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
      priceMode: "raw",
    });
    expect(rawSeries.quotes.length).toBeGreaterThan(0);
    expect(fake.calls[0]?.priceMode).toBe("raw");
    expect(fake.summaryCalls).toHaveLength(4);
    expect(fake.eventCalls).toHaveLength(2);
  });

  it("fetchInstrumentSummary normaliza sectorWeights y assetAllocation cuando Yahoo suma > 100,00% por redondeo", async () => {
    const quoteSummaryMock = vi.fn().mockResolvedValue({
      price: { shortName: "Azvalor Internacional FI", currency: "EUR" },
      topHoldings: {
        stockPosition: 0.9968,
        bondPosition: 0,
        cashPosition: 0.0033,
        otherPosition: 0,
        sectorWeightings: [
          { energy: 0.5512 },
          { basic_materials: 0.1485 },
          { consumer_defensive: 0.071 },
          { consumer_cyclical: 0.065 },
          { financial_services: 0.042 },
          { industrials: 0.041 },
          { realestate: 0.025 },
          { utilities: 0.021 },
          { communication_services: 0.016 },
          { healthcare: 0.0105 },
          { technology: 0.009 },
        ],
        holdings: [
          { symbol: "SLB", holdingName: "SLB Ltd", holdingPercent: 0.0595 },
          { symbol: "GLEN.L", holdingName: "Glencore PLC", holdingPercent: 0.0497 },
        ],
      },
    });

    const provider = new YahooFinanceMarketDataProvider({
      client: { chart: vi.fn(), quoteSummary: quoteSummaryMock },
    });

    const summary = await provider.fetchInstrumentSummary({
      symbol: "0P000171H9.F",
    });

    const sectorsTotal = summary.xray.sectorWeights.reduce(
      (sum, item) => sum + item.weightBps,
      0,
    );
    const allocationTotal =
      (summary.xray.stockBps ?? 0) +
      (summary.xray.bondBps ?? 0) +
      (summary.xray.cashBps ?? 0) +
      (summary.xray.otherBps ?? 0);

    expect(sectorsTotal).toBe(10_000);
    expect(allocationTotal).toBe(10_000);
    expect(summary.xray.topHoldings).toEqual([
      { symbol: "SLB", name: "SLB Ltd", weightBps: 595 },
      { symbol: "GLEN.L", name: "Glencore PLC", weightBps: 497 },
    ]);
  });

  it("FakeMarketDataProvider expone fixtures extendidos deterministas para ETF RV global, fondo RF AAA–BBB y fondo UCITS parcial (Spec 25 — S83)", async () => {
    const fake = new FakeMarketDataProvider();

    const rv = await fake.fetchInstrumentSummary({ symbol: "VWCE.DE" });
    expect(rv.marketSheet).toBeDefined();
    expect(rv.marketSheet?.morningstarOverallRating).toBe(5);
    expect(rv.marketSheet?.categoryTerBps).toBe(85);
    expect(rv.marketSheet?.trailingReturns?.fund.oneYearBps).not.toBeNull();
    expect(rv.marketSheet?.riskStats.map((s) => s.period)).toEqual([
      "3y",
      "5y",
    ]);
    expect(rv.marketSheet?.equityMetrics?.peHundredths).toBe(2145);
    expect(rv.marketSheet?.bondMetrics).toBeNull();
    expect(rv.marketSheet?.quarterlyReturns.length).toBeGreaterThanOrEqual(2);

    const rf = await fake.fetchInstrumentSummary({ symbol: "0P0000BONO.F" });
    expect(rf.profile.currency).toBe("EUR");
    expect(rf.xray.bondBps).toBeGreaterThan(8000);
    expect(rf.marketSheet?.equityMetrics).toBeNull();
    expect(rf.marketSheet?.morningstarOverallRating).toBeNull();
    expect(rf.marketSheet?.bondMetrics?.ratings).toMatchObject({
      aaaBps: 4500,
      aaBps: 2500,
      aBps: 2000,
      bbbBps: 1000,
    });
    expect(rf.marketSheet?.bondMetrics?.effectiveDurationHundredths).toBe(645);
    expect(rf.marketSheet?.bondMetrics?.creditQuality).toBe("AA");

    const ucits = await fake.fetchInstrumentSummary({
      symbol: "0P00000RQC.F",
    });
    expect(ucits.marketSheet).toBeDefined();
    expect(ucits.marketSheet?.morningstarOverallRating).toBeNull();
    expect(ucits.marketSheet?.riskStats).toEqual([]);
    expect(ucits.marketSheet?.equityMetrics).toBeNull();
    expect(ucits.marketSheet?.bondMetrics).toBeNull();
    expect(ucits.marketSheet?.trailingReturns?.fund.oneYearBps).not.toBeNull();
  });
});
