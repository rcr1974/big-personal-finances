import {
  daysInMonth,
  deterministicUuid,
  parseYm,
} from "./utils.mjs";

const EQUITY_PATTERN_BPS = [
  195, 115, -85, 205, 145, -55, 235, 105, -135, 185, 215, 120,
];
const ALL_WORLD_PATTERN_BPS = [
  180, 120, -90, 210, 150, -60, 240, 110, -140, 190, 220, 130,
];
const BOND_PATTERN_BPS = [
  35, 25, -40, 45, 30, -25, 50, 20, -35, 40, 35, 30,
];
const UCITS_PATTERN_BPS = [
  185, 105, -80, 195, 135, -50, 225, 95, -125, 175, 205, 115,
];

function centsToExactDecimal(cents) {
  const whole = Math.trunc(cents / 100);
  const frac = Math.abs(cents % 100);
  if (frac === 0) {
    return String(whole);
  }
  const padded = String(frac).padStart(2, "0");
  return `${String(whole)}.${padded.endsWith("0") ? padded.slice(0, 1) : padded}`;
}

function lastBusinessDayOfMonth(ym, asOfYm, asOfDate) {
  if (ym === asOfYm) {
    return asOfDate;
  }
  const { year, month } = parseYm(ym);
  const day = daysInMonth(year, month);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dow = date.getUTCDay();
  if (dow === 0) {
    date.setUTCDate(date.getUTCDate() - 2);
  } else if (dow === 6) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return date.toISOString().slice(0, 10);
}

function computeReturnBpsBigInt(prevCents, currCents) {
  const prev = BigInt(prevCents);
  const diff = BigInt(currCents - prevCents);
  const scaled = diff * 10000n;
  const half = prev / 2n;
  const rounded =
    scaled >= 0n ? (scaled + half) / prev : (scaled - half) / prev;
  return Number(rounded);
}

function buildMonthlyQuotesForTicker({
  timeline,
  yahooTicker,
  startPriceCents,
  patternBps,
}) {
  const quotes = [];
  let prevCents = null;
  let currentCents = startPriceCents;

  for (let i = 0; i < timeline.allMonths.length; i += 1) {
    const ym = timeline.allMonths[i];
    const bps = patternBps[i % patternBps.length];
    if (i > 0) {
      currentCents = Math.max(
        100,
        Math.round((currentCents * (10000 + bps)) / 10000),
      );
    }

    const returnBps =
      prevCents !== null
        ? computeReturnBpsBigInt(prevCents, currentCents)
        : null;
    prevCents = currentCents;

    quotes.push({
      id: deterministicUuid(`market-sheet-quote:${yahooTicker}:${ym}`),
      yahooTicker,
      yearMonth: ym,
      lastTradingDate: lastBusinessDayOfMonth(
        ym,
        timeline.asOfYm,
        timeline.asOfDate,
      ),
      closePrice: centsToExactDecimal(currentCents),
      returnBps,
      isPartialMonth: ym === timeline.asOfYm,
      updatedAt: timeline.exportedAt,
    });
  }

  return quotes;
}

export function buildSyntheticMarketFundSheets({ timeline }) {
  const iwdaQuotes = buildMonthlyQuotesForTicker({
    timeline,
    yahooTicker: "IWDA.AS",
    startPriceCents: 6850,
    patternBps: EQUITY_PATTERN_BPS,
  });
  const vwceQuotes = buildMonthlyQuotesForTicker({
    timeline,
    yahooTicker: "VWCE.DE",
    startPriceCents: 9120,
    patternBps: ALL_WORLD_PATTERN_BPS,
  });
  const bondQuotes = buildMonthlyQuotesForTicker({
    timeline,
    yahooTicker: "0P00000W30.F",
    startPriceCents: 9640,
    patternBps: BOND_PATTERN_BPS,
  });
  const ucitsQuotes = buildMonthlyQuotesForTicker({
    timeline,
    yahooTicker: "0P00000RQC.F",
    startPriceCents: 3280,
    patternBps: UCITS_PATTERN_BPS,
  });

  const lastIwda = iwdaQuotes[iwdaQuotes.length - 1];
  const lastVwce = vwceQuotes[vwceQuotes.length - 1];
  const lastBond = bondQuotes[bondQuotes.length - 1];
  const lastUcits = ucitsQuotes[ucitsQuotes.length - 1];

  const marketFundSheets = [
    {
      id: deterministicUuid("market-sheet:IWDA.AS"),
      yahooTicker: "IWDA.AS",
      shortName: "iShares Core MSCI World UCITS ETF",
      currency: "EUR",
      exchangeName: "AMS",
      legalType: "Exchange Traded Fund",
      fundInceptionDate: "2009-09-25",
      assetManager: "iShares",
      category: "Renta Variable Global Desarrollada",
      terBps: 20,
      categoryTerBps: 85,
      aumMillions: 84200,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      annualHoldingsTurnoverBps: 420,
      managerName: "BlackRock Asset Management Ireland",
      managerStartDate: "2009-09-25",
      description:
        "ETF UCITS de acumulación que replica el índice MSCI World en países desarrollados.",
      morningstarOverallRating: 5,
      morningstarReturnRating: 4,
      morningstarRiskRating: 3,
      lastPriceText: lastIwda.closePrice,
      lastPriceDate: lastIwda.lastTradingDate,
      fiftyTwoWeekLowText: "84.1",
      fiftyTwoWeekHighText: "105.4",
      fiftyDayAvgText: "100.2",
      twoHundredDayAvgText: "95.3",
      averageVolume: 310000,
      trailingReturns: {
        fund: {
          ytdBps: 1480,
          oneMonthBps: 195,
          threeMonthBps: 520,
          oneYearBps: 1920,
          threeYearBps: 1180,
          fiveYearBps: 1090,
          tenYearBps: 1140,
          lastBullMktBps: 2210,
          lastBearMktBps: -1290,
        },
        category: {
          ytdBps: 1180,
          oneMonthBps: 170,
          threeMonthBps: 460,
          oneYearBps: 1590,
          threeYearBps: 940,
          fiveYearBps: 880,
          tenYearBps: 910,
          lastBullMktBps: 1950,
          lastBearMktBps: -1510,
        },
        rankInCategory: {
          ytd: 16,
          oneMonth: 22,
          threeMonth: 19,
          oneYear: 14,
          threeYear: 11,
          fiveYear: 9,
          tenYear: 10,
        },
      },
      performanceOverview: {
        numYearsUp: 13,
        numYearsDown: 3,
        bestOneYrBps: 3120,
        worstOneYrBps: -1280,
        bestThreeYrBps: 1680,
        worstThreeYrBps: 540,
      },
      riskStats: [
        {
          period: "3y",
          alphaBps: 185,
          categoryAlphaBps: -15,
          betaHundredths: 100,
          categoryBetaHundredths: 95,
          rSquaredBps: 9920,
          categoryRSquaredBps: 9200,
          stdDevBps: 1320,
          categoryStdDevBps: 1390,
          sharpeHundredths: 86,
          categorySharpeHundredths: 65,
          treynorHundredths: 1150,
          categoryTreynorHundredths: 940,
          meanAnnualReturnBps: 1180,
          categoryMeanAnnualReturnBps: 940,
        },
        {
          period: "5y",
          alphaBps: 160,
          categoryAlphaBps: -25,
          betaHundredths: 99,
          categoryBetaHundredths: 96,
          rSquaredBps: 9880,
          categoryRSquaredBps: 9120,
          stdDevBps: 1410,
          categoryStdDevBps: 1490,
          sharpeHundredths: 75,
          categorySharpeHundredths: 58,
          treynorHundredths: 1040,
          categoryTreynorHundredths: 870,
          meanAnnualReturnBps: 1090,
          categoryMeanAnnualReturnBps: 880,
        },
      ],
      equityMetrics: {
        medianMarketCapMillions: 95600,
        categoryMedianMarketCapMillions: 78000,
        peHundredths: 2230,
        categoryPeHundredths: 2050,
        pbHundredths: 345,
        categoryPbHundredths: 300,
        psHundredths: 252,
        categoryPsHundredths: 215,
        pcfHundredths: 1580,
        categoryPcfHundredths: 1420,
        earningsGrowth3yBps: 1210,
        categoryEarningsGrowth3yBps: 990,
      },
      bondMetrics: null,
      quarterlyReturns: [
        { year: timeline.asOfYear - 1, q1Bps: 135, q2Bps: 480, q3Bps: 305, q4Bps: 425 },
        { year: timeline.asOfYear - 2, q1Bps: 820, q2Bps: 315, q3Bps: 250, q4Bps: 465 },
      ],
      syncStatus: "ready",
      syncError: null,
      fetchedAt: timeline.exportedAt,
      updatedAt: timeline.exportedAt,
    },
    {
      id: deterministicUuid("market-sheet:VWCE.DE"),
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
        "ETF UCITS de réplica física que sigue el índice FTSE All-World cubriendo desarrollados y emergentes.",
      morningstarOverallRating: 5,
      morningstarReturnRating: 4,
      morningstarRiskRating: 3,
      lastPriceText: lastVwce.closePrice,
      lastPriceDate: lastVwce.lastTradingDate,
      fiftyTwoWeekLowText: "104.2",
      fiftyTwoWeekHighText: "135.8",
      fiftyDayAvgText: "129.1",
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
      quarterlyReturns: [
        { year: timeline.asOfYear - 1, q1Bps: 120, q2Bps: 490, q3Bps: 310, q4Bps: 410 },
      ],
      syncStatus: "ready",
      syncError: null,
      fetchedAt: timeline.exportedAt,
      updatedAt: timeline.exportedAt,
    },
    {
      id: deterministicUuid("market-sheet:0P00000W30.F"),
      yahooTicker: "0P00000W30.F",
      shortName: "Vanguard Global Bond Index EUR Hedged Acc",
      currency: "EUR",
      exchangeName: "FRA",
      legalType: "Open Ended Investment Company",
      fundInceptionDate: "2008-03-31",
      assetManager: "Vanguard",
      category: "Renta Fija Global EUR Cubierta",
      terBps: 15,
      categoryTerBps: 68,
      aumMillions: 21400,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      annualHoldingsTurnoverBps: 3600,
      managerName: "Vanguard Fixed Income Group",
      managerStartDate: "2016-06-01",
      description:
        "Fondo indexado UCITS de renta fija global con grado de inversión y cobertura de divisa a EUR.",
      morningstarOverallRating: null,
      morningstarReturnRating: null,
      morningstarRiskRating: null,
      lastPriceText: lastBond.closePrice,
      lastPriceDate: lastBond.lastTradingDate,
      fiftyTwoWeekLowText: "95.8",
      fiftyTwoWeekHighText: "103.1",
      fiftyDayAvgText: "100.4",
      twoHundredDayAvgText: "99.2",
      averageVolume: null,
      trailingReturns: {
        fund: {
          ytdBps: 345,
          oneMonthBps: 42,
          threeMonthBps: 115,
          oneYearBps: 410,
          threeYearBps: 285,
          fiveYearBps: 120,
          tenYearBps: 165,
          lastBullMktBps: 590,
          lastBearMktBps: -480,
        },
        category: {
          ytdBps: 310,
          oneMonthBps: 35,
          threeMonthBps: 98,
          oneYearBps: 365,
          threeYearBps: 240,
          fiveYearBps: 95,
          tenYearBps: 140,
          lastBullMktBps: 540,
          lastBearMktBps: -520,
        },
        rankInCategory: {
          ytd: 28,
          oneMonth: 32,
          threeMonth: 24,
          oneYear: 22,
          threeYear: 19,
          fiveYear: 26,
          tenYear: 21,
        },
      },
      performanceOverview: {
        numYearsUp: 11,
        numYearsDown: 4,
        bestOneYrBps: 740,
        worstOneYrBps: -1310,
        bestThreeYrBps: 410,
        worstThreeYrBps: -315,
      },
      riskStats: [
        {
          period: "3y",
          alphaBps: 45,
          categoryAlphaBps: 10,
          betaHundredths: 98,
          categoryBetaHundredths: 96,
          rSquaredBps: 9640,
          categoryRSquaredBps: 9120,
          stdDevBps: 540,
          categoryStdDevBps: 590,
          sharpeHundredths: 48,
          categorySharpeHundredths: 35,
          treynorHundredths: 265,
          categoryTreynorHundredths: 215,
          meanAnnualReturnBps: 285,
          categoryMeanAnnualReturnBps: 240,
        },
      ],
      equityMetrics: null,
      bondMetrics: {
        ratings: {
          aaaBps: 4500,
          aaBps: 2500,
          aBps: 2000,
          bbbBps: 1000,
          bbBps: 0,
          bBps: 0,
          belowBBps: 0,
          usGovernmentBps: 0,
          otherBps: 0,
        },
        effectiveDurationHundredths: 645,
        effectiveMaturityHundredths: 810,
        creditQuality: "AA",
      },
      quarterlyReturns: [
        { year: timeline.asOfYear - 1, q1Bps: 85, q2Bps: 92, q3Bps: 74, q4Bps: 94 },
      ],
      syncStatus: "ready",
      syncError: null,
      fetchedAt: timeline.exportedAt,
      updatedAt: timeline.exportedAt,
    },
    {
      id: deterministicUuid("market-sheet:0P00000RQC.F"),
      yahooTicker: "0P00000RQC.F",
      shortName: "Vanguard Global Stock Index Inv EUR Acc",
      currency: "EUR",
      exchangeName: "FRA",
      legalType: "Open Ended Investment Company",
      fundInceptionDate: "2008-06-20",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 18,
      categoryTerBps: null,
      aumMillions: 18900,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      annualHoldingsTurnoverBps: null,
      managerName: null,
      managerStartDate: null,
      description:
        "Fondo UCITS indexado de renta variable global en euros con cobertura parcial en Yahoo Finance.",
      morningstarOverallRating: null,
      morningstarReturnRating: null,
      morningstarRiskRating: null,
      lastPriceText: lastUcits.closePrice,
      lastPriceDate: lastUcits.lastTradingDate,
      fiftyTwoWeekLowText: null,
      fiftyTwoWeekHighText: null,
      fiftyDayAvgText: null,
      twoHundredDayAvgText: null,
      averageVolume: null,
      trailingReturns: {
        fund: {
          ytdBps: 1380,
          oneMonthBps: null,
          threeMonthBps: null,
          oneYearBps: 1810,
          threeYearBps: 1090,
          fiveYearBps: null,
          tenYearBps: null,
          lastBullMktBps: null,
          lastBearMktBps: null,
        },
        category: {
          ytdBps: null,
          oneMonthBps: null,
          threeMonthBps: null,
          oneYearBps: null,
          threeYearBps: null,
          fiveYearBps: null,
          tenYearBps: null,
          lastBullMktBps: null,
          lastBearMktBps: null,
        },
        rankInCategory: {
          ytd: null,
          oneMonth: null,
          threeMonth: null,
          oneYear: null,
          threeYear: null,
          fiveYear: null,
          tenYear: null,
        },
      },
      performanceOverview: null,
      riskStats: [],
      equityMetrics: null,
      bondMetrics: null,
      quarterlyReturns: [],
      syncStatus: "ready",
      syncError: null,
      fetchedAt: timeline.exportedAt,
      updatedAt: timeline.exportedAt,
    },
  ];

  return {
    marketFundSheets,
    marketFundMonthlyQuotes: [
      ...iwdaQuotes,
      ...vwceQuotes,
      ...bondQuotes,
      ...ucitsQuotes,
    ],
  };
}
