import { describe, expect, it } from "vitest";
import { createMarketFundSheet } from "@/domain/entities/MarketFundSheet";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketFullHistoryOutput,
  MarketFundExtendedSummaryData,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import { MarketFundSheetBuilder } from "@/domain/services/market-sheet/MarketFundSheetBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { MAX_MARKET_FUND_MONTHLY_QUOTES } from "@/shared/contracts/market-fund-sheet.contract";

const USER_ID = "user-s84-builder";
const NOW_ISO = "2026-12-20T10:00:00.000Z";

function createTestClock(iso: string): Clock {
  return {
    now: () => new Date(iso),
    nowIso: () => iso,
    todayIso: () => iso.slice(0, 10),
    currentYearMonth: () => YearMonth.fromIsoDate(iso.slice(0, 10)),
  };
}

const SAMPLE_EXTENDED_DATA: MarketFundExtendedSummaryData = {
  exchangeName: "GER",
  legalType: "Exchange Traded Fund",
  fundInceptionDate: "2019-07-23",
  categoryTerBps: 85,
  annualHoldingsTurnoverBps: 450,
  managerName: "Vanguard Equity Index Group",
  managerStartDate: "2019-07-23",
  morningstarOverallRating: 5,
  morningstarReturnRating: 4,
  morningstarRiskRating: 3,
  lastPriceText: "132.45",
  lastPriceDate: "2026-12-14",
  fiftyTwoWeekLowText: "104.2",
  fiftyTwoWeekHighText: "135.8",
  fiftyDayAvgText: "129.1",
  twoHundredDayAvgText: "121.55",
  averageVolume: 245_000,
  trailingReturns: {
    fund: {
      ytdBps: 1420,
      oneMonthBps: 215,
      threeMonthBps: 540,
      oneYearBps: 1890,
      threeYearBps: 1120,
      fiveYearBps: 1050,
      tenYearBps: null,
      lastBullMktBps: 2150,
      lastBearMktBps: -1320,
    },
    category: {
      ytdBps: 1180,
      oneMonthBps: 190,
      threeMonthBps: 480,
      oneYearBps: 1590,
      threeYearBps: 940,
      fiveYearBps: 880,
      tenYearBps: 820,
      lastBullMktBps: 1950,
      lastBearMktBps: -1510,
    },
    rankInCategory: {
      ytd: 18,
      oneMonth: 25,
      threeMonth: 22,
      oneYear: 15,
      threeYear: 12,
      fiveYear: 10,
      tenYear: null,
    },
  },
  performanceOverview: {
    numYearsUp: 6,
    numYearsDown: 1,
    bestOneYrBps: 2790,
    worstOneYrBps: -1301,
    bestThreeYrBps: 1520,
    worstThreeYrBps: 610,
  },
  riskStats: [
    {
      period: "3y",
      alphaBps: 170,
      categoryAlphaBps: -15,
      betaHundredths: 100,
      categoryBetaHundredths: 95,
      rSquaredBps: 9910,
      categoryRSquaredBps: 9200,
      stdDevBps: 1310,
      categoryStdDevBps: 1390,
      sharpeHundredths: 84,
      categorySharpeHundredths: 65,
      treynorHundredths: 1120,
      categoryTreynorHundredths: 940,
      meanAnnualReturnBps: 1120,
      categoryMeanAnnualReturnBps: 940,
    },
    {
      period: "5y",
      alphaBps: 145,
      categoryAlphaBps: -30,
      betaHundredths: 99,
      categoryBetaHundredths: 96,
      rSquaredBps: 9850,
      categoryRSquaredBps: 9100,
      stdDevBps: 1420,
      categoryStdDevBps: 1490,
      sharpeHundredths: 72,
      categorySharpeHundredths: 58,
      treynorHundredths: 1015,
      categoryTreynorHundredths: 870,
      meanAnnualReturnBps: 1050,
      categoryMeanAnnualReturnBps: 880,
    },
  ],
  equityMetrics: {
    medianMarketCapMillions: 92_400,
    categoryMedianMarketCapMillions: 78_000,
    peHundredths: 2145,
    categoryPeHundredths: 2010,
    pbHundredths: 320,
    categoryPbHundredths: 295,
    psHundredths: 240,
    categoryPsHundredths: 210,
    pcfHundredths: 1520,
    categoryPcfHundredths: 1410,
    earningsGrowth3yBps: 1180,
    categoryEarningsGrowth3yBps: 990,
  },
  bondMetrics: null,
  quarterlyReturns: [
    { year: 2025, q1Bps: 120, q2Bps: 490, q3Bps: 310, q4Bps: 410 },
  ],
};

function createTestSummary(
  overrides: Partial<MarketInstrumentSummary> = {},
): MarketInstrumentSummary {
  return {
    symbol: "VWCE.DE",
    profile: {
      shortName: "Vanguard FTSE All-World UCITS ETF",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 22,
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      description: "ETF global UCITS.",
    },
    xray: {
      stockBps: 9840,
      bondBps: 0,
      cashBps: 120,
      otherBps: 40,
      peHundredths: 2145,
      pbHundredths: 320,
      peCategoryHundredths: 2010,
      pbCategoryHundredths: 295,
      topHoldings: [],
      sectorWeights: [],
    },
    marketSheet: SAMPLE_EXTENDED_DATA,
    ...overrides,
  };
}

function createTestHistory(
  overrides: Partial<MarketFullHistoryOutput> = {},
): MarketFullHistoryOutput {
  return {
    meta: {
      symbol: "VWCE.DE",
      shortName: "Vanguard FTSE All-World UCITS ETF",
      exchangeName: "GER",
      currency: "EUR",
    },
    fromDate: "2024-01-01",
    toDate: "2026-12-20",
    quotes: [
      { date: "2025-11-15", closePrice: "99.00" },
      { date: "2025-11-28", closePrice: "100" },
      { date: "2025-12-10", closePrice: "102.5" },
      { date: "2025-12-30", closePrice: "105" },
      { date: "2026-01-30", closePrice: "110.25" },
      { date: "2026-12-18", closePrice: "132.45" },
      // Fecha futura que debe descartarse
      { date: "2027-01-15", closePrice: "140.00" },
      // Precio inválido que debe descartarse
      { date: "2026-02-27", closePrice: "0" },
    ],
    dividends: [],
    splits: [],
    ...overrides,
  };
}

describe("MarketFundSheetBuilder (dominio puro S84)", () => {
  it("construye MarketFundMonthlyQuote[] vía MarketHistoryAggregator con returnBps BigInt exacto y marca mes parcial", () => {
    const clock = createTestClock(NOW_ISO);
    const history = createTestHistory();

    let seq = 0;
    const quotes = MarketFundSheetBuilder.buildMonthlyQuotes({
      userId: USER_ID,
      yahooTicker: "vwce.de",
      series: { meta: history.meta, quotes: history.quotes },
      clock,
      nowIso: NOW_ISO,
      idFactory: () =>
        `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
    });

    expect(quotes).toHaveLength(4);
    expect(quotes.map((q) => q.yearMonth)).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-12",
    ]);

    // Primer mes: sin mes previo -> returnBps = null
    expect(quotes[0]).toMatchObject({
      yahooTicker: "VWCE.DE",
      yearMonth: "2025-11",
      lastTradingDate: "2025-11-28",
      closePrice: "100",
      returnBps: null,
      isPartialMonth: false,
    });
    // 100 -> 105 = +5,00% (+500 bps)
    expect(quotes[1]).toMatchObject({
      yearMonth: "2025-12",
      lastTradingDate: "2025-12-30",
      closePrice: "105",
      returnBps: 500,
      isPartialMonth: false,
    });
    // 105 -> 110.25 = +5,00% (+500 bps)
    expect(quotes[2]).toMatchObject({
      yearMonth: "2026-01",
      lastTradingDate: "2026-01-30",
      closePrice: "110.25",
      returnBps: 500,
      isPartialMonth: false,
    });
    // Hueco entre 2026-01 y 2026-12 -> sin 2026-11 => returnBps = null y mes actual => isPartialMonth = true
    expect(quotes[3]).toMatchObject({
      yearMonth: "2026-12",
      lastTradingDate: "2026-12-18",
      closePrice: "132.45",
      returnBps: null,
      isPartialMonth: true,
    });
  });

  it("acota la serie mensual a MAX_MARKET_FUND_MONTHLY_QUOTES (600) conservando los meses más recientes", () => {
    const clock = createTestClock("2026-12-20T10:00:00.000Z");
    const dailyQuotes: { date: string; closePrice: string }[] = [];
    // 55 años * 12 = 660 meses (1972-01..2026-12)
    for (let year = 1972; year <= 2026; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        dailyQuotes.push({
          date: `${String(year)}-${String(month).padStart(2, "0")}-15`,
          closePrice: "100.5",
        });
      }
    }

    const monthly = MarketFundSheetBuilder.buildMonthlyQuotes({
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      series: {
        meta: {
          symbol: "VWCE.DE",
          shortName: "VWCE",
          exchangeName: "GER",
          currency: "EUR",
        },
        quotes: dailyQuotes,
      },
      clock,
      nowIso: NOW_ISO,
    });

    expect(monthly).toHaveLength(MAX_MARKET_FUND_MONTHLY_QUOTES);
    expect(monthly[0]?.yearMonth).toBe("1977-01");
    expect(monthly[monthly.length - 1]?.yearMonth).toBe("2026-12");
  });

  it("construye MarketFundSheet combinando summary + history y fallback a la última cotización mensual", () => {
    const clock = createTestClock(NOW_ISO);
    const history = createTestHistory();
    const monthlyQuotes = MarketFundSheetBuilder.buildMonthlyQuotes({
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      series: { meta: history.meta, quotes: history.quotes },
      clock,
      nowIso: NOW_ISO,
    });

    const summaryWithoutPrice = createTestSummary({
      marketSheet: {
        ...SAMPLE_EXTENDED_DATA,
        lastPriceText: null,
        lastPriceDate: null,
      },
    });

    const sheet = MarketFundSheetBuilder.buildSheet({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      existing: null,
      summary: summaryWithoutPrice,
      history,
      monthlyQuotes,
      nowIso: NOW_ISO,
    });

    expect(sheet.syncStatus).toBe("ready");
    expect(sheet.syncError).toBeNull();
    expect(sheet.fetchedAt).toBe(NOW_ISO);
    expect(sheet.terBps).toBe(22);
    expect(sheet.categoryTerBps).toBe(85);
    expect(sheet.morningstarOverallRating).toBe(5);
    expect(sheet.lastPriceText).toBe("132.45");
    expect(sheet.lastPriceDate).toBe("2026-12-18");
    expect(sheet.riskStats).toHaveLength(2);
    expect(sheet.equityMetrics?.peHundredths).toBe(2145);
  });

  it("preserva datos fundamentales previos cuando summary=null (sync parcial solo con history)", () => {
    const previousSheet = createMarketFundSheet({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      shortName: "Vanguard FTSE All-World UCITS ETF",
      currency: "EUR",
      assetManager: "Vanguard",
      terBps: 22,
      morningstarOverallRating: 5,
      syncStatus: "ready",
      fetchedAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });

    const clock = createTestClock(NOW_ISO);
    const history = createTestHistory();
    const monthlyQuotes = MarketFundSheetBuilder.buildMonthlyQuotes({
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      series: { meta: history.meta, quotes: history.quotes },
      clock,
      nowIso: NOW_ISO,
    });

    const sheet = MarketFundSheetBuilder.buildSheet({
      id: previousSheet.id,
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      existing: previousSheet,
      summary: null,
      history,
      monthlyQuotes,
      nowIso: NOW_ISO,
    });

    expect(sheet.assetManager).toBe("Vanguard");
    expect(sheet.terBps).toBe(22);
    expect(sheet.morningstarOverallRating).toBe(5);
    expect(sheet.lastPriceText).toBe("132.45");
    expect(sheet.lastPriceDate).toBe("2026-12-18");
    expect(sheet.syncStatus).toBe("ready");
  });

  it("buildSyncingSheet y buildErrorSheet preservan datos previos y fetchedAt exitoso", () => {
    const existing = createMarketFundSheet({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      shortName: "Vanguard FTSE All-World",
      terBps: 22,
      syncStatus: "ready",
      fetchedAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });

    const syncing = MarketFundSheetBuilder.buildSyncingSheet({
      existing,
      id: existing.id,
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      nowIso: NOW_ISO,
    });
    expect(syncing.syncStatus).toBe("syncing");
    expect(syncing.syncError).toBeNull();
    expect(syncing.terBps).toBe(22);
    expect(syncing.fetchedAt).toBe("2026-11-01T00:00:00.000Z");

    const errored = MarketFundSheetBuilder.buildErrorSheet({
      existing,
      id: existing.id,
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      syncError: "Yahoo Finance ha limitado temporalmente las consultas (429).",
      nowIso: NOW_ISO,
    });
    expect(errored.syncStatus).toBe("error");
    expect(errored.syncError).toContain("429");
    expect(errored.terBps).toBe(22);
    expect(errored.fetchedAt).toBe("2026-11-01T00:00:00.000Z");
  });

  it("construye yearRows compatibles con la matriz mensual (Regla 2B) y coverageSummary", () => {
    const clock = createTestClock("2026-03-15T10:00:00.000Z");
    const dailyQuotes: { date: string; closePrice: string }[] = [
      { date: "2024-12-30", closePrice: "100" },
    ];
    // 12 meses completos en 2025 con +1% mensual (+100 bps)
    let price = 100;
    for (let m = 1; m <= 12; m += 1) {
      price = Number((price * 1.01).toFixed(4));
      dailyQuotes.push({
        date: `2025-${String(m).padStart(2, "0")}-28`,
        closePrice: String(price),
      });
    }
    // 2 meses en 2026 (año incompleto -> effectiveAnnualReturnBps = null)
    dailyQuotes.push(
      { date: "2026-01-30", closePrice: "114" },
      { date: "2026-02-27", closePrice: "115.14" },
    );

    const quotes = MarketFundSheetBuilder.buildMonthlyQuotes({
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      series: {
        meta: {
          symbol: "VWCE.DE",
          shortName: "VWCE",
          exchangeName: "GER",
          currency: "EUR",
        },
        quotes: dailyQuotes,
      },
      clock,
      nowIso: "2026-03-15T10:00:00.000Z",
    });

    const yearRows = MarketFundSheetBuilder.buildYearRows("VWCE.DE", quotes);
    expect(yearRows.map((r) => r.year)).toEqual([2026, 2025, 2024]);

    const row2025 = yearRows.find((r) => r.year === 2025);
    expect(row2025?.months).toHaveLength(12);
    expect(row2025?.monthsWithReturnCount).toBe(12);
    expect(row2025?.annualOrigin).toBe("computed_monthly");
    expect(row2025?.effectiveAnnualReturnBps).toBeGreaterThan(1200);

    const row2026 = yearRows.find((r) => r.year === 2026);
    expect(row2026?.monthsWithReturnCount).toBe(2);
    expect(row2026?.annualOrigin).toBe("missing");
    expect(row2026?.effectiveAnnualReturnBps).toBeNull();

    const summary = createTestSummary();
    const sheet = MarketFundSheetBuilder.buildSheet({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_ID,
      yahooTicker: "VWCE.DE",
      existing: null,
      summary,
      history: null,
      monthlyQuotes: quotes,
      nowIso: "2026-03-15T10:00:00.000Z",
    });

    const coverage = MarketFundSheetBuilder.buildCoverageSummary(
      sheet,
      quotes,
      yearRows,
    );
    expect(coverage).toEqual({
      monthlyQuotesCount: 15,
      firstYearMonth: "2024-12",
      lastYearMonth: "2026-02",
      yearsCount: 3,
      hasPerformance: true,
      hasRiskStats: true,
      hasEquityMetrics: true,
      hasBondMetrics: false,
    });
  });
});
