import { describe, expect, it } from "vitest";
import { mapQuoteSummaryToFundamentals } from "@/infrastructure/market-data/yahoo-summary-fundamentals.helpers";
import { mapQuoteSummaryToPerformance } from "@/infrastructure/market-data/yahoo-summary-performance.helpers";
import {
  mapQuoteSummaryResponse,
  mapQuoteSummaryToMarketSheet,
} from "@/infrastructure/market-data/yahoo-summary.helpers";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import {
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MarketFundBondMetricsSchema,
  MarketFundEquityMetricsSchema,
  MarketFundPerformanceOverviewSchema,
  MarketFundQuarterlyReturnSchema,
  MarketFundRiskStatSchema,
  MarketFundTrailingReturnsSchema,
} from "@/shared/contracts/market-fund-sheet.contract";

describe("Helpers extendidos de quoteSummary (Spec 25 — S83)", () => {
  it("extrae todos los bloques extendidos de un ETF RV global con conversiones exactas a bps/hundredths/texto", () => {
    const raw = {
      price: {
        shortName: "Vanguard FTSE All-World UCITS ETF",
        currency: "eur",
        exchangeName: "  XETRA  ",
        regularMarketPrice: 132.4567894,
        regularMarketTime: new Date("2026-12-14T16:30:00.000Z"),
        averageDailyVolume3Month: 245_000.4,
      },
      fundProfile: {
        family: "Vanguard",
        categoryName: "Global Large-Cap Blend Equity",
        legalType: "  Exchange Traded Fund  ",
        styleBoxUrl: "https://s.yimg.com/morningstar/stylebox-large-blend.png",
        feesExpensesInvestment: {
          annualReportExpenseRatio: 0.0022,
          annualHoldingsTurnover: 0.045,
          totalNetAssets: 29_450_000_000,
        },
        feesExpensesInvestmentCat: {
          annualReportExpenseRatio: 0.0085,
        },
        managementInfo: {
          managerName: "  Vanguard Equity Index Group  ",
          startdate: new Date("2019-07-23T00:00:00.000Z"),
        },
      },
      defaultKeyStatistics: {
        fundInceptionDate: new Date("2019-07-23T00:00:00.000Z"),
        legalType: "ETF Fallback",
        annualHoldingsTurnover: 0.06,
        morningStarOverallRating: 5,
        morningStarRiskRating: 3,
        priceToBook: 3.1,
      },
      summaryDetail: {
        currency: "EUR",
        fiftyTwoWeekLow: 104.2,
        fiftyTwoWeekHigh: 135.8,
        fiftyDayAverage: 129.105,
        twoHundredDayAverage: 121.55,
        averageVolume: 245_120,
        trailingPE: 20.1,
      },
      fundPerformance: {
        trailingReturns: {
          ytd: 0.142,
          oneMonth: 0.0215,
          threeMonth: 0.054,
          oneYear: 0.189,
          threeYear: 0.112,
          fiveYear: 0.105,
          tenYear: null,
          lastBullMkt: 0.215,
          lastBearMkt: -0.132,
        },
        trailingReturnsCat: {
          ytd: 0.118,
          oneMonth: 0.019,
          threeMonth: 0.048,
          oneYear: 0.159,
          threeYear: 0.094,
          fiveYear: 0.088,
          tenYear: 0.082,
          lastBullMkt: 0.195,
          lastBearMkt: -0.151,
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
        performanceOverview: {
          morningStarReturnRating: 4,
          numYearsUp: 6,
          numYearsDown: 1,
          bestOneYrTotalReturn: 0.279,
          worstOneYrTotalReturn: -0.1301,
          bestThreeYrTotalReturn: 0.152,
          worstThreeYrTotalReturn: 0.061,
        },
        riskOverviewStatistics: {
          riskStatistics: [
            {
              year: "5y",
              alpha: 1.45,
              beta: 0.99,
              rSquared: 98.5,
              stdDev: 14.2,
              sharpeRatio: 0.72,
              treynorRatio: 10.15,
              meanAnnualReturn: 10.5,
            },
            {
              year: "3Y",
              alpha: 1.7,
              beta: 1.0,
              rSquared: 99.1,
              stdDev: 13.1,
              sharpeRatio: 0.84,
              treynorRatio: 11.2,
              meanAnnualReturn: 11.2,
            },
          ],
        },
        riskOverviewStatisticsCat: {
          riskStatisticsCat: [
            {
              year: "5y",
              alpha: -0.3,
              beta: 0.96,
              rSquared: 91.0,
              stdDev: 14.9,
              sharpeRatio: 0.58,
              treynorRatio: 8.7,
              meanAnnualReturn: 8.8,
            },
            {
              year: "3y",
              alpha: -0.15,
              beta: 0.95,
              rSquared: 92.0,
              stdDev: 13.9,
              sharpeRatio: 0.65,
              treynorRatio: 9.4,
              meanAnnualReturn: 9.4,
            },
          ],
        },
        pastQuarterlyReturns: {
          returns: [
            { year: 2024, q1: 0.081, q2: 0.031, q3: 0.024, q4: 0.045 },
            { year: 2025, q1: 0.012, q2: 0.049, q3: 0.031, q4: null },
          ],
        },
      },
      topHoldings: {
        stockPosition: 0.984,
        equityHoldings: {
          medianMarketCap: 92_400_000_000,
          medianMarketCapCat: 78_000_000_000,
          priceToEarnings: 21.454,
          priceToEarningsCat: 19.8,
          priceToBook: 3.15,
          priceToBookCat: 2.9,
          priceToSales: 2.4,
          priceToSalesCat: 2.1,
          priceToCashflow: 15.2,
          priceToCashflowCat: 14.1,
          threeYearEarningsGrowth: 0.118,
          threeYearEarningsGrowthCat: 0.099,
        },
      },
    };

    const summary = mapQuoteSummaryResponse("VWCE.DE", raw);
    const sheet = summary.marketSheet;

    expect(sheet).toBeDefined();
    expect(sheet?.exchangeName).toBe("XETRA");
    expect(sheet?.legalType).toBe("Exchange Traded Fund");
    expect(sheet?.fundInceptionDate).toBe("2019-07-23");
    expect(sheet?.categoryTerBps).toBe(85);
    expect(sheet?.annualHoldingsTurnoverBps).toBe(450);
    expect(sheet?.managerName).toBe("Vanguard Equity Index Group");
    expect(sheet?.managerStartDate).toBe("2019-07-23");
    expect(sheet?.morningstarOverallRating).toBe(5);
    expect(sheet?.morningstarReturnRating).toBe(4);
    expect(sheet?.morningstarRiskRating).toBe(3);
    expect(sheet?.lastPriceText).toBe("132.456789");
    expect(sheet?.lastPriceDate).toBe("2026-12-14");
    expect(sheet?.fiftyTwoWeekLowText).toBe("104.2");
    expect(sheet?.fiftyTwoWeekHighText).toBe("135.8");
    expect(sheet?.fiftyDayAvgText).toBe("129.105");
    expect(sheet?.twoHundredDayAvgText).toBe("121.55");
    expect(sheet?.averageVolume).toBe(245_120);

    expect(ClosePriceTextSchema.safeParse(sheet?.lastPriceText).success).toBe(
      true,
    );
    expect(
      MarketFundTrailingReturnsSchema.parse(sheet?.trailingReturns).fund.ytdBps,
    ).toBe(1420);
    expect(sheet?.trailingReturns?.category.lastBearMktBps).toBe(-1510);
    expect(sheet?.trailingReturns?.rankInCategory.fiveYear).toBe(10);

    expect(
      MarketFundPerformanceOverviewSchema.parse(sheet?.performanceOverview),
    ).toEqual({
      numYearsUp: 6,
      numYearsDown: 1,
      bestOneYrBps: 2790,
      worstOneYrBps: -1301,
      bestThreeYrBps: 1520,
      worstThreeYrBps: 610,
    });

    expect(sheet?.riskStats.map((r) => r.period)).toEqual(["3y", "5y"]);
    for (const stat of sheet?.riskStats ?? []) {
      expect(MarketFundRiskStatSchema.safeParse(stat).success).toBe(true);
    }
    expect(sheet?.riskStats[0]).toMatchObject({
      period: "3y",
      alphaBps: 170,
      categoryAlphaBps: -15,
      betaHundredths: 100,
      rSquaredBps: 9910,
      stdDevBps: 1310,
      sharpeHundredths: 84,
      treynorHundredths: 1120,
      meanAnnualReturnBps: 1120,
    });

    expect(
      MarketFundEquityMetricsSchema.parse(sheet?.equityMetrics),
    ).toEqual({
      medianMarketCapMillions: 92_400,
      categoryMedianMarketCapMillions: 78_000,
      peHundredths: 2145,
      categoryPeHundredths: 1980,
      pbHundredths: 315,
      categoryPbHundredths: 290,
      psHundredths: 240,
      categoryPsHundredths: 210,
      pcfHundredths: 1520,
      categoryPcfHundredths: 1410,
      earningsGrowth3yBps: 1180,
      categoryEarningsGrowth3yBps: 990,
    });

    expect(sheet?.bondMetrics).toBeNull();
    expect(sheet?.quarterlyReturns).toEqual([
      { year: 2025, q1Bps: 120, q2Bps: 490, q3Bps: 310, q4Bps: null },
      { year: 2024, q1Bps: 810, q2Bps: 310, q3Bps: 240, q4Bps: 450 },
    ]);
    for (const q of sheet?.quarterlyReturns ?? []) {
      expect(MarketFundQuarterlyReturnSchema.safeParse(q).success).toBe(true);
    }

    // CSP: nunca exponer styleBoxUrl ni URLs externas de imagen
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toContain("styleBoxUrl");
    expect(serialized).not.toContain("s.yimg.com");
    expect(serialized).not.toContain(".png");
  });

  it("extrae calidad crediticia AAA–BBB, duración, vencimiento y fallback averageMaturity para fondos de renta fija", () => {
    const raw = {
      summaryDetail: {
        navPrice: 101.25,
        averageMaturity: 8.1,
      },
      topHoldings: {
        bondRatings: [
          { aaa: 0.45 },
          { aa: 0.25 },
          { a: 0.2 },
          { bbb: 0.1 },
          { bb: 0 },
          { b: 0 },
          { below_b: 0 },
          { us_government: 0 },
          { other: 0 },
        ],
        bondHoldings: {
          duration: 6.45,
          creditQuality: "  AA\u202E  ",
        },
      },
    };

    const fundamentals = mapQuoteSummaryToFundamentals(raw);

    expect(fundamentals.lastPriceText).toBe("101.25");
    expect(fundamentals.equityMetrics).toBeNull();
    expect(fundamentals.morningstarOverallRating).toBeNull();
    expect(MarketFundBondMetricsSchema.parse(fundamentals.bondMetrics)).toEqual(
      {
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
    );
  });

  it("degrada limpiamente en fondos UCITS vacíos/parciales y aplica fallback trailingReturnsNav", () => {
    const emptySheet = mapQuoteSummaryToMarketSheet(null);
    expect(emptySheet.trailingReturns).toBeNull();
    expect(emptySheet.performanceOverview).toBeNull();
    expect(emptySheet.riskStats).toEqual([]);
    expect(emptySheet.equityMetrics).toBeNull();
    expect(emptySheet.bondMetrics).toBeNull();
    expect(emptySheet.quarterlyReturns).toEqual([]);

    const partialPerf = mapQuoteSummaryToPerformance({
      fundPerformance: {
        trailingReturnsNav: {
          ytd: 0.055,
          oneYear: 0.1234,
        },
      },
    });
    expect(partialPerf.trailingReturns?.fund.ytdBps).toBe(550);
    expect(partialPerf.trailingReturns?.fund.oneYearBps).toBe(1234);
    expect(partialPerf.trailingReturns?.category.ytdBps).toBeNull();
    expect(partialPerf.trailingReturns?.rankInCategory.ytd).toBeNull();
  });

  it("descarta NaN, Infinity, -0, valores fuera de rango, sanitiza control/BiDi y respeta límites de array", () => {
    const manyQuarters = Array.from({ length: 35 }, (_, idx) => ({
      year: 2000 + idx,
      q1: 0.01,
      q2: -0.0,
      q3: Number.NaN,
      q4: Number.POSITIVE_INFINITY,
    }));

    const sheet = mapQuoteSummaryToMarketSheet({
      price: {
        exchangeName: "\u0000GER\u202E\u0007",
        regularMarketPrice: Number.NaN,
      },
      fundProfile: {
        legalType: "\u001FUCITS\u2066",
        styleBoxUrl: "https://evil.example/tracker.svg",
        managementInfo: {
          managerName: "  Gestor\u202E Seguro  ",
          startdate: new Date("invalid-date"),
        },
      },
      defaultKeyStatistics: {
        morningStarOverallRating: 6,
        morningStarRiskRating: 0,
        annualHoldingsTurnover: Number.POSITIVE_INFINITY,
      },
      summaryDetail: {
        fiftyTwoWeekLow: -10,
        fiftyTwoWeekHigh: Number.POSITIVE_INFINITY,
        fiftyDayAverage: 0,
        twoHundredDayAverage: Number.NaN,
        averageVolume: -500,
      },
      fundPerformance: {
        rankInCategory: {
          ytd: 0,
          oneMonth: 101,
          oneYear: 42.7,
        },
        performanceOverview: {
          morningStarReturnRating: 3.5,
          numYearsUp: -1,
          numYearsDown: 500,
          bestOneYrTotalReturn: Number.POSITIVE_INFINITY,
        },
        riskOverviewStatistics: {
          riskStatistics: [
            {
              year: "1y", // periodo fuera de enum
              alpha: 1,
              beta: 1,
              rSquared: 95,
              stdDev: 10,
              sharpeRatio: 1,
              treynorRatio: 5,
              meanAnnualReturn: 8,
            },
            {
              year: "3y",
              alpha: -0,
              beta: Number.NaN,
              rSquared: 120, // > 100% -> null
              stdDev: -4, // negativo -> null
              sharpeRatio: Number.NEGATIVE_INFINITY,
              treynorRatio: 0,
              meanAnnualReturn: 5.5,
            },
          ],
        },
        pastQuarterlyReturns: {
          returns: [
            ...manyQuarters,
            { year: 1850, q1: 0.02 }, // año fuera de AnalysisYearSchema
            { year: 2025, q1: 0.99 }, // duplicado: se conserva la primera ocurrencia
          ],
        },
      },
      topHoldings: {
        equityHoldings: {
          medianMarketCap: -100,
          priceToEarnings: Number.NaN,
          priceToBook: 0,
          priceToSales: -2,
          priceToCashflow: Number.POSITIVE_INFINITY,
          threeYearEarningsGrowth: Number.NaN,
        },
      },
    });

    expect(sheet.exchangeName).toBe("GER");
    expect(sheet.legalType).toBe("UCITS");
    expect(sheet.managerName).toBe("Gestor Seguro");
    expect(sheet.managerStartDate).toBeNull();
    expect(sheet.morningstarOverallRating).toBeNull();
    expect(sheet.morningstarReturnRating).toBeNull();
    expect(sheet.morningstarRiskRating).toBeNull();
    expect(sheet.lastPriceText).toBeNull();
    expect(sheet.fiftyTwoWeekLowText).toBeNull();
    expect(sheet.fiftyTwoWeekHighText).toBeNull();
    expect(sheet.fiftyDayAvgText).toBeNull();
    expect(sheet.twoHundredDayAvgText).toBeNull();
    expect(sheet.averageVolume).toBeNull();
    expect(sheet.annualHoldingsTurnoverBps).toBeNull();
    expect(sheet.trailingReturns).toBeNull();
    expect(sheet.performanceOverview).toBeNull();
    expect(sheet.equityMetrics).toBeNull();
    expect(sheet.bondMetrics).toBeNull();

    expect(sheet.riskStats).toHaveLength(1);
    expect(sheet.riskStats[0]).toEqual({
      period: "3y",
      alphaBps: 0,
      categoryAlphaBps: null,
      betaHundredths: null,
      categoryBetaHundredths: null,
      rSquaredBps: null,
      categoryRSquaredBps: null,
      stdDevBps: null,
      categoryStdDevBps: null,
      sharpeHundredths: null,
      categorySharpeHundredths: null,
      treynorHundredths: 0,
      categoryTreynorHundredths: null,
      meanAnnualReturnBps: 550,
      categoryMeanAnnualReturnBps: null,
    });
    expect(Object.is(sheet.riskStats[0]?.alphaBps, 0)).toBe(true);

    expect(sheet.quarterlyReturns).toHaveLength(
      MAX_MARKET_FUND_QUARTERLY_RETURNS,
    );
    expect(sheet.quarterlyReturns[0]?.year).toBe(2034);
    expect(Object.is(sheet.quarterlyReturns[0]?.q2Bps, 0)).toBe(true);
    expect(JSON.stringify(sheet)).not.toContain("evil.example");
  });

  it("ignora claves de Object.prototype (constructor, toString, __proto__) en bondRatings", () => {
    const rawRatings = JSON.parse(
      '[{"constructor":0.5,"toString":0.25,"__proto__":0.1,"aaa":0.6}]',
    ) as Record<string, unknown>[];
    const fundamentals = mapQuoteSummaryToFundamentals({
      topHoldings: { bondRatings: rawRatings },
    });

    expect(fundamentals.bondMetrics?.ratings.aaaBps).toBe(6000);
    expect(
      Object.keys(fundamentals.bondMetrics?.ratings ?? {}),
    ).not.toContain("function Object() { [native code] }");
    expect(Object.keys(fundamentals.bondMetrics?.ratings ?? {})).toHaveLength(9);
  });
});
