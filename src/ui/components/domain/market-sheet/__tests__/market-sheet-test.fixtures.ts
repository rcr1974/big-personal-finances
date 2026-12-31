import type { InstrumentDetailYearRowDto } from "@/shared/contracts/instruments.contract";
import type {
  GetMarketFundSheetResponseDto,
  MarketFundSheetDto,
  SyncMarketFundSheetResponseDto,
} from "@/shared/contracts/market-fund-sheet.contract";

const SHEET_ID = "88888888-8888-4888-8888-888888888888";

function buildYearRow(year: number): InstrumentDetailYearRowDto {
  return {
    year,
    months: Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      return {
        month,
        yearMonth: `${year}-${String(month).padStart(2, "0")}`,
        closePrice: month === 1 ? "128.40" : month === 2 ? "132.45" : null,
        storedReturnBps: month === 1 ? 185 : month === 2 ? 315 : null,
        effectiveReturnBps: month === 1 ? 185 : month === 2 ? 315 : null,
        returnOrigin: month <= 2 ? "stored" : "missing",
        source: month <= 2 ? "yahoo_finance" : null,
      };
    }),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: 506,
    annualOrigin: "computed_monthly",
    monthsWithReturnCount: 2,
  };
}

export function buildMarketFundSheetFixture(
  overrides?: Partial<MarketFundSheetDto>,
): MarketFundSheetDto {
  return {
    id: SHEET_ID,
    yahooTicker: "VWCE.DE",
    shortName: "Vanguard FTSE All-World UCITS ETF",
    currency: "EUR",
    exchangeName: "GER",
    legalType: "Exchange Traded Fund",
    fundInceptionDate: "2019-07-23",
    assetManager: "Vanguard",
    category: "Renta Variable Global",
    terBps: 22,
    categoryTerBps: 85,
    aumMillions: 29450,
    aumCurrency: "EUR",
    dividendYieldBps: 165,
    annualHoldingsTurnoverBps: 450,
    managerName: "Vanguard Equity Index Group",
    managerStartDate: "2019-07-23",
    description:
      "ETF UCITS de réplica física que sigue el índice FTSE All-World.",
    morningstarOverallRating: 5,
    morningstarReturnRating: 4,
    morningstarRiskRating: 3,
    lastPriceText: "132.45",
    lastPriceDate: "2026-12-14",
    fiftyTwoWeekLowText: "104.20",
    fiftyTwoWeekHighText: "135.80",
    fiftyDayAvgText: "129.10",
    twoHundredDayAvgText: "121.55",
    averageVolume: 245000,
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
    ],
    equityMetrics: {
      medianMarketCapMillions: 92400,
      categoryMedianMarketCapMillions: 78000,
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
    quarterlyReturns: [],
    syncStatus: "ready",
    syncError: null,
    fetchedAt: "2026-12-14T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  };
}

export function buildMarketFundSheetResponseFixture(
  yahooTicker = "VWCE.DE",
  sheetOverrides?: Partial<MarketFundSheetDto>,
): GetMarketFundSheetResponseDto {
  const sheet = buildMarketFundSheetFixture({ yahooTicker, ...sheetOverrides });
  return {
    exists: true,
    yahooTicker,
    sheet,
    monthlyQuotes: [],
    yearRows: [buildYearRow(2026)],
    coverageSummary: {
      monthlyQuotesCount: 2,
      firstYearMonth: "2026-01",
      lastYearMonth: "2026-02",
      yearsCount: 1,
      hasPerformance: true,
      hasRiskStats: true,
      hasEquityMetrics: true,
      hasBondMetrics: false,
    },
    linkedEntities: {
      vehicles: [],
      analysisInstruments: [],
      watchlistInstruments: [],
    },
  };
}

export function buildSyncMarketFundSheetResponseFixture(
  yahooTicker = "VWCE.DE",
  overrides?: Partial<SyncMarketFundSheetResponseDto>,
): SyncMarketFundSheetResponseDto {
  return {
    reusedCache: false,
    warnings: [],
    sheet: buildMarketFundSheetFixture({ yahooTicker }),
    monthlyQuotesCount: 24,
    propagated: {
      xrayTargetsUpdated: 1,
      dividendTargetsUpdated: 1,
      analysisInstrumentsUpdated: 1,
      watchlistInstrumentsUpdated: 1,
    },
    ...overrides,
  };
}

export function buildBondMarketFundSheetResponseFixture(
  yahooTicker = "0P0000BONO.F",
): GetMarketFundSheetResponseDto {
  return {
    ...buildMarketFundSheetResponseFixture(yahooTicker, {
      shortName: "Vanguard Euro Government Bond Index",
      currency: "EUR",
      morningstarOverallRating: null,
      morningstarReturnRating: null,
      morningstarRiskRating: null,
      trailingReturns: null,
      performanceOverview: null,
      riskStats: [],
      equityMetrics: null,
      bondMetrics: {
        ratings: {
          aaaBps: 4500,
          aaBps: 2500,
          aBps: 2000,
          bbbBps: 1000,
          bbBps: null,
          bBps: null,
          belowBBps: null,
          usGovernmentBps: null,
          otherBps: null,
        },
        effectiveDurationHundredths: 725,
        effectiveMaturityHundredths: 890,
        creditQuality: "AA-",
      },
    }),
    yearRows: [],
    coverageSummary: {
      monthlyQuotesCount: 0,
      firstYearMonth: null,
      lastYearMonth: null,
      yearsCount: 0,
      hasPerformance: false,
      hasRiskStats: false,
      hasEquityMetrics: false,
      hasBondMetrics: true,
    },
  };
}

export function buildPartialUcitsSheetResponseFixture(
  yahooTicker = "0P0001UCITS.F",
): GetMarketFundSheetResponseDto {
  const bondBase = buildBondMarketFundSheetResponseFixture(yahooTicker);
  return {
    ...bondBase,
    sheet: {
      ...bondBase.sheet!,
      shortName: "Fondo UCITS Parcial",
      assetManager: null,
      category: null,
      terBps: null,
      categoryTerBps: null,
      aumMillions: null,
      dividendYieldBps: null,
      annualHoldingsTurnoverBps: null,
      managerName: null,
      description: null,
      fiftyTwoWeekLowText: null,
      fiftyTwoWeekHighText: null,
      fiftyDayAvgText: null,
      twoHundredDayAvgText: null,
      bondMetrics: null,
    },
  };
}
