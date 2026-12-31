import type { InstrumentDetailYearRowDto } from "@/shared/contracts/instruments.contract";
import type {
  GetMarketFundSheetResponseDto,
  MarketFundSheetDto,
  SyncMarketFundSheetResponseDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";

const SHEET_ID = "88888888-8888-4888-8888-888888888888";
const XRAY_ID = "99999999-9999-4999-8999-999999999999";

function buildMarketYearRow(year: number): InstrumentDetailYearRowDto {
  return {
    year,
    months: Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      return {
        month,
        yearMonth: `${year}-${String(month).padStart(2, "0")}`,
        closePrice: month === 1 ? "120.50" : month === 2 ? "124.10" : null,
        storedReturnBps: month === 1 ? 210 : month === 2 ? 299 : null,
        effectiveReturnBps: month === 1 ? 210 : month === 2 ? 299 : null,
        returnOrigin: month <= 2 ? "stored" : "missing",
        source: month <= 2 ? "yahoo_finance" : null,
      };
    }),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: 515,
    annualOrigin: "computed_monthly",
    monthsWithReturnCount: 2,
  };
}

export function buildSampleMarketFundSheet(
  overrides?: Partial<MarketFundSheetDto>,
): MarketFundSheetDto {
  return {
    id: SHEET_ID,
    yahooTicker: "0P000185P2.F",
    shortName: "Fidelity MSCI World Index P-ACC-EUR",
    currency: "EUR",
    exchangeName: "FRA",
    legalType: "Open Ended Investment Company",
    fundInceptionDate: "2018-03-20",
    assetManager: "FIL Investment Management",
    category: "Global Large-Cap Blend Equity",
    terBps: 12,
    categoryTerBps: 115,
    aumMillions: 8400,
    aumCurrency: "EUR",
    dividendYieldBps: 0,
    annualHoldingsTurnoverBps: 400,
    managerName: "Geode Capital Management",
    managerStartDate: "2018-03-20",
    description:
      "Fondo indexado global que replica el índice MSCI World con costes reducidos.",
    morningstarOverallRating: 5,
    morningstarReturnRating: 5,
    morningstarRiskRating: 3,
    lastPriceText: "147.90",
    lastPriceDate: "2026-11-30",
    fiftyTwoWeekLowText: "120.00",
    fiftyTwoWeekHighText: "152.00",
    fiftyDayAvgText: "144.20",
    twoHundredDayAvgText: "136.80",
    averageVolume: null,
    trailingReturns: {
      fund: {
        ytdBps: 1640,
        oneMonthBps: 240,
        threeMonthBps: 510,
        oneYearBps: 2180,
        threeYearBps: 1090,
        fiveYearBps: 1320,
        tenYearBps: null,
        lastBullMktBps: 2800,
        lastBearMktBps: -1450,
      },
      category: {
        ytdBps: 1410,
        oneMonthBps: 190,
        threeMonthBps: 420,
        oneYearBps: 1850,
        threeYearBps: 890,
        fiveYearBps: 1100,
        tenYearBps: null,
        lastBullMktBps: 2400,
        lastBearMktBps: -1620,
      },
      rankInCategory: {
        ytd: 18,
        oneMonth: 21,
        threeMonth: 19,
        oneYear: 15,
        threeYear: 12,
        fiveYear: 11,
        tenYear: null,
      },
    },
    performanceOverview: {
      numYearsUp: 7,
      numYearsDown: 1,
      bestOneYrBps: 2950,
      worstOneYrBps: -1290,
      bestThreeYrBps: 1610,
      worstThreeYrBps: 420,
    },
    riskStats: [
      {
        period: "3y",
        alphaBps: 185,
        categoryAlphaBps: -40,
        betaHundredths: 99,
        categoryBetaHundredths: 96,
        rSquaredBps: 9850,
        categoryRSquaredBps: 9100,
        stdDevBps: 1410,
        categoryStdDevBps: 1480,
        sharpeHundredths: 112,
        categorySharpeHundredths: 85,
        treynorHundredths: 1180,
        categoryTreynorHundredths: 910,
        meanAnnualReturnBps: 1090,
        categoryMeanAnnualReturnBps: 890,
      },
    ],
    equityMetrics: {
      medianMarketCapMillions: 142000,
      categoryMedianMarketCapMillions: 98000,
      peHundredths: 2140,
      categoryPeHundredths: 1980,
      pbHundredths: 325,
      categoryPbHundredths: 290,
      psHundredths: 240,
      categoryPsHundredths: 210,
      pcfHundredths: 1560,
      categoryPcfHundredths: 1420,
      earningsGrowth3yBps: 1180,
      categoryEarningsGrowth3yBps: 950,
    },
    bondMetrics: null,
    quarterlyReturns: [],
    syncStatus: "ready",
    syncError: null,
    fetchedAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    ...overrides,
  };
}

export function buildSampleMarketFundSheetResponse(
  yahooTicker = "0P000185P2.F",
  sheetOverrides?: Partial<MarketFundSheetDto>,
): GetMarketFundSheetResponseDto {
  const sheet = buildSampleMarketFundSheet({ yahooTicker, ...sheetOverrides });
  return {
    exists: true,
    yahooTicker,
    sheet,
    monthlyQuotes: [],
    yearRows: [buildMarketYearRow(2026)],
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

export function buildSampleSyncMarketFundSheetResponse(
  yahooTicker = "0P000185P2.F",
  overrides?: Partial<SyncMarketFundSheetResponseDto>,
): SyncMarketFundSheetResponseDto {
  return {
    reusedCache: false,
    warnings: [],
    sheet: buildSampleMarketFundSheet({ yahooTicker }),
    monthlyQuotesCount: 24,
    propagated: {
      xrayTargetsUpdated: 1,
      dividendTargetsUpdated: 0,
      analysisInstrumentsUpdated: 0,
      watchlistInstrumentsUpdated: 0,
    },
    ...overrides,
  };
}

export function buildSampleManualXRayResponse(
  vehicleId: string,
  instrumentName: string,
  yahooTicker: string | null,
): GetInstrumentXRayResponseDto {
  return {
    scope: "vehicle",
    instrumentId: vehicleId,
    instrumentName,
    yahooTicker,
    snapshot: {
      id: XRAY_ID,
      scope: "vehicle",
      instrumentId: vehicleId,
      targetId: vehicleId,
      yahooTicker,
      coverageStatus: "full",
      assetAllocation: {
        stockBps: 10000,
        bondBps: null,
        cashBps: null,
        otherBps: null,
      },
      assetAllocationSource: "manual",
      valuation: {
        peHundredths: null,
        pbHundredths: null,
        peCategoryHundredths: null,
        pbCategoryHundredths: null,
      },
      topHoldings: [
        {
          symbol: "ASML",
          name: "ASML Holding N.V.",
          weightBps: 10000,
          source: "manual",
          yahooWeightBps: null,
        },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 10000 }],
      sectorWeightsSource: "manual",
      compositionOrigin: "manual",
      totalHoldingsWeightBps: 10000,
      hasWeightOverflow: false,
      fetchedAt: null,
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
  };
}
