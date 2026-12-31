import { describe, expect, it } from "vitest";
import { createMarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import { createMarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { ValidationError } from "@/domain/errors/DomainError";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { ALL_DEFAULT_CATALOG_OPTION_SEEDS } from "@/domain/services/CatalogOptionSeed";
import {
  BackupFileSchema,
  BackupFileV11Schema,
  type BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";

const NOW_ISO = "2026-12-15T10:00:00.000Z";
const USER_ID = "local-user";
const SHEET_ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const SHEET_ID_B = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const QUOTE_ID_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const QUOTE_ID_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";

function buildDefaultCatalogBackupItems() {
  return ALL_DEFAULT_CATALOG_OPTION_SEEDS.map((seed, idx) => ({
    id: `10000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    catalogType: seed.catalogType,
    key: seed.key,
    label: seed.label,
    shortLabel: seed.shortLabel,
    sortOrder: seed.sortOrder,
    isSystem: true,
    isActive: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  }));
}

function buildValidSheetParams() {
  return {
    id: SHEET_ID_A,
    userId: USER_ID,
    yahooTicker: "  vwce.de  ",
    shortName: "Vanguard FTSE All-World UCITS ETF",
    currency: "eur",
    exchangeName: "XETRA",
    legalType: "Exchange Traded Fund",
    fundInceptionDate: "2019-07-23",
    assetManager: "Vanguard",
    category: "Global Large-Cap Blend Equity",
    terBps: 22,
    categoryTerBps: 85,
    aumMillions: 18_500,
    aumCurrency: "eur",
    dividendYieldBps: 0,
    annualHoldingsTurnoverBps: 450,
    managerName: "Vanguard Equity Index Group",
    managerStartDate: "2019-07-23",
    description: "ETF global\u202E con texto seguro\u0007 y limpio.",
    morningstarOverallRating: 5,
    morningstarReturnRating: 4,
    morningstarRiskRating: 3,
    lastPriceText: "132.4500",
    lastPriceDate: "2026-12-14",
    fiftyTwoWeekLowText: "104.20",
    fiftyTwoWeekHighText: "135.80",
    fiftyDayAvgText: "129.10",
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
        period: "5y" as const,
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
      {
        period: "3y" as const,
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
    },
    bondMetrics: null,
    quarterlyReturns: [
      { year: 2024, q1Bps: 810, q2Bps: 310, q3Bps: 240, q4Bps: 450 },
      { year: 2025, q1Bps: 120, q2Bps: 490, q3Bps: 310, q4Bps: null },
    ],
    syncStatus: "ready" as const,
    syncError: null,
    fetchedAt: NOW_ISO,
    updatedAt: NOW_ISO,
  };
}

function buildValidV11Backup(): BackupFileV11Dto {
  const sheet = createMarketFundSheet(buildValidSheetParams());
  const { userId: _u1, ...portableSheet } = sheet;
  const quote1 = createMarketFundMonthlyQuote({
    id: QUOTE_ID_1,
    userId: USER_ID,
    yahooTicker: "VWCE.DE",
    yearMonth: "2026-11",
    lastTradingDate: "2026-11-30",
    closePrice: "129.65",
    returnBps: null,
    isPartialMonth: false,
    updatedAt: NOW_ISO,
  });
  const quote2 = createMarketFundMonthlyQuote({
    id: QUOTE_ID_2,
    userId: USER_ID,
    yahooTicker: "VWCE.DE",
    yearMonth: "2026-12",
    lastTradingDate: "2026-12-14",
    closePrice: "132.45",
    returnBps: 216,
    isPartialMonth: true,
    updatedAt: NOW_ISO,
  });
  const { userId: _u2, ...portableQuote1 } = quote1;
  const { userId: _u3, ...portableQuote2 } = quote2;

  return {
    schemaVersion: 11,
    exportedAt: NOW_ISO,
    appVersion: "1.0.0",
    data: {
      settings: {
        currency: "EUR",
        anomalyThresholdPct: 25,
        anomalyAlertsEnabled: true,
      },
      catalogOptions: buildDefaultCatalogBackupItems(),
      accounts: [],
      monthlyFlows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      goals: [],
      analysisInstruments: [],
      instrumentAnnualReturns: [],
      instrumentMonthlyReturns: [],
      watchlistInstruments: [],
      watchlistLinks: [],
      watchlistTags: [],
      watchlistAnnualReturns: [],
      watchlistMonthlyReturns: [],
      bucketTargets: [],
      instrumentXraySnapshots: [],
      instrumentDividendSnapshots: [],
      stressTestAssumptions: [],
      stressTestCustomCrises: [],
      retirementScenarios: [],
      marketFundSheets: [
        {
          ...portableSheet,
          riskStats: [...portableSheet.riskStats],
          quarterlyReturns: [...portableSheet.quarterlyReturns],
        },
      ],
      marketFundMonthlyQuotes: [portableQuote1, portableQuote2],
    },
  };
}

describe("MarketFundSheet y MarketFundMonthlyQuote (Entidades de Dominio — S82)", () => {
  it("crea una ficha de mercado válida normalizando ticker/divisas, sanitizando texto y ordenando bloques", () => {
    const sheet = createMarketFundSheet(buildValidSheetParams());

    expect(sheet.yahooTicker).toBe("VWCE.DE");
    expect(sheet.currency).toBe("EUR");
    expect(sheet.aumCurrency).toBe("EUR");
    expect(sheet.description).toBe("ETF global con texto seguro y limpio.");
    expect(sheet.riskStats.map((item) => item.period)).toEqual(["3y", "5y"]);
    expect(sheet.quarterlyReturns.map((item) => item.year)).toEqual([
      2025, 2024,
    ]);
    expect(sheet.morningstarOverallRating).toBe(5);
    expect(sheet.syncStatus).toBe("ready");
  });

  it("admite un fondo de renta fija con calidad crediticia y datos parciales UCITS", () => {
    const bondSheet = createMarketFundSheet({
      id: SHEET_ID_B,
      userId: USER_ID,
      yahooTicker: "0p0000bono.f",
      shortName: "Euro Bond Fund",
      currency: "EUR",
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
      syncStatus: "ready",
      updatedAt: NOW_ISO,
    });

    expect(bondSheet.yahooTicker).toBe("0P0000BONO.F");
    expect(bondSheet.equityMetrics).toBeNull();
    expect(bondSheet.morningstarOverallRating).toBeNull();
    expect(bondSheet.bondMetrics?.ratings.aaaBps).toBe(4500);
    expect(bondSheet.bondMetrics?.effectiveDurationHundredths).toBe(645);
  });

  it("rechaza invariantes inválidos en MarketFundSheet (ticker SSRF, decimales no enteros en bps, rating fuera 1..5, precio inválido y duplicados)", () => {
    expect(() =>
      createMarketFundSheet({
        ...buildValidSheetParams(),
        yahooTicker: "../evil",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundSheet({
        ...buildValidSheetParams(),
        terBps: 22.5,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundSheet({
        ...buildValidSheetParams(),
        morningstarOverallRating: 6,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundSheet({
        ...buildValidSheetParams(),
        lastPriceText: "0.00",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundSheet({
        ...buildValidSheetParams(),
        fundInceptionDate: "2024-02-31",
      }),
    ).toThrow(ValidationError);

    const valid = buildValidSheetParams();
    expect(() =>
      createMarketFundSheet({
        ...valid,
        riskStats: [valid.riskStats[0]!, valid.riskStats[0]!],
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundSheet({
        ...valid,
        quarterlyReturns: [
          valid.quarterlyReturns[0]!,
          valid.quarterlyReturns[0]!,
        ],
      }),
    ).toThrow(ValidationError);
  });

  it("valida MarketFundMonthlyQuote (decimal exacto, normalización -0 y coherencia lastTradingDate con yearMonth)", () => {
    const quote = createMarketFundMonthlyQuote({
      id: QUOTE_ID_1,
      userId: USER_ID,
      yahooTicker: " vwce.de ",
      yearMonth: "2026-11",
      lastTradingDate: "2026-11-30",
      closePrice: "129.650000",
      returnBps: -0,
      isPartialMonth: false,
      updatedAt: NOW_ISO,
    });

    expect(quote.yahooTicker).toBe("VWCE.DE");
    expect(Object.is(quote.returnBps, 0)).toBe(true);

    expect(() =>
      createMarketFundMonthlyQuote({
        id: QUOTE_ID_1,
        userId: USER_ID,
        yahooTicker: "VWCE.DE",
        yearMonth: "2026-11",
        lastTradingDate: "2026-12-01",
        closePrice: "129.65",
        returnBps: 100,
        isPartialMonth: false,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundMonthlyQuote({
        id: QUOTE_ID_1,
        userId: USER_ID,
        yahooTicker: "VWCE.DE",
        yearMonth: "2026-11",
        lastTradingDate: "2026-11-30",
        closePrice: "-12.50",
        returnBps: 100,
        isPartialMonth: false,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createMarketFundMonthlyQuote({
        id: QUOTE_ID_1,
        userId: USER_ID,
        yahooTicker: "VWCE.DE",
        yearMonth: "2026-11",
        lastTradingDate: "2026-11-30",
        closePrice: "129.65",
        returnBps: 12.34,
        isPartialMonth: false,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });
});

describe("BackupIntegrityValidator — MarketFundSheet v11 (S82)", () => {
  it("acepta un backup v11 válido en BackupFileV11Schema, BackupFileSchema y BackupIntegrityValidator", () => {
    const valid = buildValidV11Backup();
    expect(BackupFileV11Schema.parse(valid).schemaVersion).toBe(11);
    expect(BackupFileSchema.parse(valid).schemaVersion).toBe(11);
    expect(BackupIntegrityValidator.validate(valid)).toEqual([]);
  });

  it("rechaza yahooTicker duplicado en marketFundSheets, cotización huérfana y duplicado (yahooTicker, yearMonth)", () => {
    const dupTicker = buildValidV11Backup();
    dupTicker.data.marketFundSheets.push({
      ...dupTicker.data.marketFundSheets[0]!,
      id: SHEET_ID_B,
    });
    expect(
      BackupIntegrityValidator.validate(dupTicker).some((e) =>
        e.includes("duplicada"),
      ),
    ).toBe(true);

    const orphanQuote = buildValidV11Backup();
    orphanQuote.data.marketFundMonthlyQuotes[0]!.yahooTicker = "ORPHAN.DE";
    expect(
      BackupIntegrityValidator.validate(orphanQuote).some((e) =>
        e.includes("inexistente"),
      ),
    ).toBe(true);

    const dupMonth = buildValidV11Backup();
    dupMonth.data.marketFundMonthlyQuotes[1]!.yearMonth = "2026-11";
    dupMonth.data.marketFundMonthlyQuotes[1]!.lastTradingDate = "2026-11-28";
    expect(
      BackupIntegrityValidator.validate(dupMonth).some((e) =>
        e.includes("duplicada"),
      ),
    ).toBe(true);
  });

  it("rechaza más de 600 cotizaciones mensuales por ticker en v11", () => {
    const tooMany = buildValidV11Backup();
    tooMany.data.marketFundMonthlyQuotes = Array.from(
      { length: 601 },
      (_, idx) => {
        const year = 1975 + Math.floor(idx / 12);
        const month = (idx % 12) + 1;
        const ym = `${String(year)}-${String(month).padStart(2, "0")}`;
        return {
          id: `20000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
          yahooTicker: "VWCE.DE",
          yearMonth: ym,
          lastTradingDate: `${ym}-28`,
          closePrice: "100.00",
          returnBps: 50,
          isPartialMonth: false,
          updatedAt: NOW_ISO,
        };
      },
    );

    const errors = BackupIntegrityValidator.validate(tooMany);
    expect(errors.some((e) => e.includes("600"))).toBe(true);
  });
});
