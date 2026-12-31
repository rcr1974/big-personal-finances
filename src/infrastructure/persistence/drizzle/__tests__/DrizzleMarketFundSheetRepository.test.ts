import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import { createMarketFundSheet } from "@/domain/entities/MarketFundSheet";
import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { createTransactionalRepositories } from "@/infrastructure/di/modules/repositories.module";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import { BackupFileV11Schema } from "@/shared/contracts/backup.contract";

const FIXED_ISO = "2026-12-15T10:00:00.000Z";
const USER_A = "user-market-sheet-a";
const USER_B = "user-market-sheet-b";

class FixedClock implements Clock {
  now(): Date {
    return new Date(FIXED_ISO);
  }
  nowIso(): string {
    return FIXED_ISO;
  }
  todayIso(): string {
    return FIXED_ISO.slice(0, 10);
  }
  currentYearMonth(): YearMonth {
    return YearMonth.of(2026, 12);
  }
}

function buildSampleEquitySheet(userId: string, ticker = "VWCE.DE") {
  return createMarketFundSheet({
    id: crypto.randomUUID(),
    userId,
    yahooTicker: ticker,
    shortName: "Vanguard FTSE All-World UCITS ETF",
    currency: "EUR",
    exchangeName: "XETRA",
    legalType: "Exchange Traded Fund",
    fundInceptionDate: "2019-07-23",
    assetManager: "Vanguard",
    category: "Global Large-Cap Blend Equity",
    terBps: 22,
    categoryTerBps: 85,
    aumMillions: 18_500,
    aumCurrency: "EUR",
    dividendYieldBps: 0,
    annualHoldingsTurnoverBps: 450,
    managerName: "Vanguard Equity Index Group",
    managerStartDate: "2019-07-23",
    description: "ETF global de acumulación.",
    morningstarOverallRating: 5,
    morningstarReturnRating: 4,
    morningstarRiskRating: 3,
    lastPriceText: "132.45",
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
      { year: 2025, q1Bps: 120, q2Bps: 490, q3Bps: 310, q4Bps: 220 },
    ],
    syncStatus: "ready",
    syncError: null,
    fetchedAt: FIXED_ISO,
    updatedAt: FIXED_ISO,
  });
}

function buildQuote(
  userId: string,
  yahooTicker: string,
  yearMonth: string,
  lastTradingDate: string,
  closePrice: string,
  returnBps: number | null,
  isPartialMonth = false,
) {
  return createMarketFundMonthlyQuote({
    id: crypto.randomUUID(),
    userId,
    yahooTicker,
    yearMonth,
    lastTradingDate,
    closePrice,
    returnBps,
    isPartialMonth,
    updatedAt: FIXED_ISO,
  });
}

describe("DrizzleMarketFundSheetRepository & Backup v11 (SQLite :memory: 0000..0012)", () => {
  let container: AppContainer;

  beforeEach(async () => {
    container = await createContainer({
      databaseUrl: ":memory:",
      clock: new FixedClock(),
      migrate: true,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("persiste y actualiza fichas por (userId, yahooTicker), serializa los 6 bloques JSON y aplica ON DELETE CASCADE en cotizaciones", async () => {
    const sheetsRepo = container.repositories.marketFundSheets;
    const quotesRepo = container.repositories.marketFundMonthlyQuotes;

    const initial = buildSampleEquitySheet(USER_A, "VWCE.DE");
    await sheetsRepo.upsert(USER_A, initial);

    const found = await sheetsRepo.findByTicker(USER_A, " vwce.de ");
    expect(found).not.toBeNull();
    expect(found?.yahooTicker).toBe("VWCE.DE");
    expect(found?.terBps).toBe(22);
    expect(found?.trailingReturns?.fund.oneYearBps).toBe(1890);
    expect(found?.riskStats).toHaveLength(1);
    expect(found?.equityMetrics?.peHundredths).toBe(2145);
    expect(found?.quarterlyReturns).toHaveLength(1);

    const updated = createMarketFundSheet({
      ...initial,
      id: crypto.randomUUID(),
      terBps: 19,
      lastPriceText: "134.10",
      updatedAt: "2026-12-16T10:00:00.000Z",
    });
    await sheetsRepo.upsert(USER_A, updated);
    expect(await sheetsRepo.countByUser(USER_A)).toBe(1);

    const afterUpsert = await sheetsRepo.findByTicker(USER_A, "VWCE.DE");
    expect(afterUpsert?.terBps).toBe(19);
    expect(afterUpsert?.lastPriceText).toBe("134.10");

    await quotesRepo.insertMany(USER_A, [
      buildQuote(USER_A, "VWCE.DE", "2026-11", "2026-11-30", "129.65", null),
      buildQuote(USER_A, "VWCE.DE", "2026-12", "2026-12-14", "134.10", 343, true),
    ]);
    expect(await quotesRepo.countByTicker(USER_A, "VWCE.DE")).toBe(2);

    // Eliminar la ficha padre elimina en cascada sus cotizaciones
    await sheetsRepo.deleteByTicker(USER_A, "VWCE.DE");
    expect(await sheetsRepo.countByUser(USER_A)).toBe(0);
    expect(await quotesRepo.countByTicker(USER_A, "VWCE.DE")).toBe(0);
  });

  it("ejecuta reemplazo limpio atómico deleteByTicker + insertMany en UnitOfWork y hace rollback real ante fallo", async () => {
    const sheetsRepo = container.repositories.marketFundSheets;
    const quotesRepo = container.repositories.marketFundMonthlyQuotes;
    const uow = new DrizzleUnitOfWork(
      container.db,
      createTransactionalRepositories,
    );

    await sheetsRepo.upsert(USER_A, buildSampleEquitySheet(USER_A, "VWCE.DE"));
    await quotesRepo.insertMany(USER_A, [
      buildQuote(USER_A, "VWCE.DE", "2026-09", "2026-09-30", "120.00", null),
      buildQuote(USER_A, "VWCE.DE", "2026-10", "2026-10-30", "124.00", 333),
      buildQuote(USER_A, "VWCE.DE", "2026-11", "2026-11-30", "129.65", 456),
    ]);

    // Reemplazo limpio: borra 2026-09..11 e inserta solo 2026-10..12
    await uow.run(async (repos) => {
      await repos.marketFundMonthlyQuotes.deleteByTicker(USER_A, "VWCE.DE");
      await repos.marketFundMonthlyQuotes.insertMany(USER_A, [
        buildQuote(USER_A, "VWCE.DE", "2026-12", "2026-12-14", "132.45", 216, true),
        buildQuote(USER_A, "VWCE.DE", "2026-10", "2026-10-30", "124.50", null),
        buildQuote(USER_A, "VWCE.DE", "2026-11", "2026-11-30", "129.65", 414),
      ]);
    });

    const replaced = await quotesRepo.findByTicker(USER_A, "VWCE.DE");
    expect(replaced.map((q) => q.yearMonth)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(replaced[0]?.closePrice).toBe("124.50");
    expect(replaced[2]?.isPartialMonth).toBe(true);

    // Rollback real si falla insertMany tras deleteByTicker
    await container.db.run(
      sql.raw(`
        CREATE TRIGGER abort_quote_replace
        BEFORE INSERT ON market_fund_monthly_quotes
        WHEN NEW.year_month = '2026-12' AND NEW.close_price = '999.99'
        BEGIN
          SELECT RAISE(ABORT, 'simulated mid-tx quote failure');
        END;
      `),
    );

    await expect(
      uow.run(async (repos) => {
        await repos.marketFundMonthlyQuotes.deleteByTicker(USER_A, "VWCE.DE");
        await repos.marketFundMonthlyQuotes.insertMany(USER_A, [
          buildQuote(USER_A, "VWCE.DE", "2026-12", "2026-12-14", "999.99", 0),
        ]);
      }),
    ).rejects.toThrow();

    const intactAfterRollback = await quotesRepo.findByTicker(USER_A, "VWCE.DE");
    expect(intactAfterRollback.map((q) => q.yearMonth)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(intactAfterRollback[2]?.closePrice).toBe("132.45");
  });

  it("garantiza aislamiento estricto por userId en market_fund_sheets y market_fund_monthly_quotes", async () => {
    const sheetsRepo = container.repositories.marketFundSheets;
    const quotesRepo = container.repositories.marketFundMonthlyQuotes;

    await sheetsRepo.upsert(USER_A, buildSampleEquitySheet(USER_A, "VWCE.DE"));
    await quotesRepo.insertMany(USER_A, [
      buildQuote(USER_A, "VWCE.DE", "2026-11", "2026-11-30", "129.65", null),
    ]);

    expect(await sheetsRepo.findAll(USER_B)).toEqual([]);
    expect(await sheetsRepo.findByTicker(USER_B, "VWCE.DE")).toBeNull();
    expect(await sheetsRepo.findByTickers(USER_B, ["VWCE.DE"])).toEqual([]);
    expect(await sheetsRepo.countByUser(USER_B)).toBe(0);
    expect(await quotesRepo.findAll(USER_B)).toEqual([]);
    expect(await quotesRepo.findByTicker(USER_B, "VWCE.DE")).toEqual([]);
    expect(await quotesRepo.countByUser(USER_B)).toBe(0);

    // Mutaciones de USER_B no afectan a USER_A
    await quotesRepo.deleteByTicker(USER_B, "VWCE.DE");
    await quotesRepo.deleteAllByUser(USER_B);
    await sheetsRepo.deleteByTicker(USER_B, "VWCE.DE");
    await sheetsRepo.deleteAllByUser(USER_B);

    expect(await sheetsRepo.countByUser(USER_A)).toBe(1);
    expect(await quotesRepo.countByUser(USER_A)).toBe(1);
  });

  it("integra ExportBackupJson v11, ResetAppData, Preview/Import round-trip v11 y retrocompatibilidad v10 -> v11", async () => {
    const demoLoaded = await container.useCases.settings.loadDemoData.execute(
      USER_A,
    );
    expect(demoLoaded.counts.marketFundSheets).toBeGreaterThanOrEqual(2);
    expect(demoLoaded.counts.marketFundMonthlyQuotes).toBeGreaterThan(0);

    // Limpiar fichas demo para probar el round-trip exacto sobre 2 fichas (RV + RF) y 3 cotizaciones
    await container.repositories.marketFundMonthlyQuotes.deleteAllByUser(
      USER_A,
    );
    await container.repositories.marketFundSheets.deleteAllByUser(USER_A);

    const bondSheet = createMarketFundSheet({
      id: crypto.randomUUID(),
      userId: USER_A,
      yahooTicker: "0P0000BONO.F",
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
        effectiveDurationHundredths: 640,
        effectiveMaturityHundredths: 815,
        creditQuality: "AA",
      },
      syncStatus: "ready",
      fetchedAt: FIXED_ISO,
      updatedAt: FIXED_ISO,
    });

    await container.repositories.marketFundSheets.upsert(
      USER_A,
      buildSampleEquitySheet(USER_A, "VWCE.DE"),
    );
    await container.repositories.marketFundSheets.upsert(USER_A, bondSheet);
    await container.repositories.marketFundMonthlyQuotes.insertMany(USER_A, [
      buildQuote(USER_A, "VWCE.DE", "2026-11", "2026-11-30", "129.65", null),
      buildQuote(USER_A, "VWCE.DE", "2026-12", "2026-12-14", "132.45", 216, true),
      buildQuote(USER_A, "0P0000BONO.F", "2026-11", "2026-11-30", "101.20", null),
    ]);

    const exportedV11 = BackupFileV11Schema.parse(
      await container.useCases.backup.exportJson.execute(USER_A),
    );
    expect(exportedV11.schemaVersion).toBe(11);
    expect(exportedV11.data.marketFundSheets).toHaveLength(2);
    expect(exportedV11.data.marketFundMonthlyQuotes).toHaveLength(3);

    await container.useCases.settings.resetAppData.execute(USER_A);
    expect(
      await container.repositories.marketFundSheets.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.marketFundMonthlyQuotes.countByUser(USER_A),
    ).toBe(0);

    const previewV11 = await container.useCases.backup.previewImport.execute(
      USER_A,
      exportedV11,
    );
    expect(previewV11.isValid).toBe(true);
    expect(previewV11.schemaVersion).toBe(11);
    expect(previewV11.incomingCounts?.marketFundSheets).toBe(2);
    expect(previewV11.incomingCounts?.marketFundMonthlyQuotes).toBe(3);

    const importedV11 = await container.useCases.backup.importJson.execute(
      USER_A,
      exportedV11,
    );
    expect(importedV11.counts.marketFundSheets).toBe(2);
    expect(importedV11.counts.marketFundMonthlyQuotes).toBe(3);
    expect(
      await container.repositories.marketFundSheets.countByUser(USER_A),
    ).toBe(2);
    expect(
      await container.repositories.marketFundMonthlyQuotes.countByUser(USER_A),
    ).toBe(3);

    // Retrocompatibilidad v10 -> v11: importar v10 sin fichas limpia las tablas nuevas
    const {
      marketFundSheets: _mfs,
      marketFundMonthlyQuotes: _mfmq,
      ...v10Data
    } = exportedV11.data;
    const legacyV10Payload = {
      ...exportedV11,
      schemaVersion: 10 as const,
      data: v10Data,
    };

    const previewV10 = await container.useCases.backup.previewImport.execute(
      USER_A,
      legacyV10Payload,
    );
    expect(previewV10.isValid).toBe(true);
    expect(previewV10.schemaVersion).toBe(10);
    expect(previewV10.incomingCounts?.marketFundSheets).toBe(0);
    expect(previewV10.incomingCounts?.marketFundMonthlyQuotes).toBe(0);

    const importedV10 = await container.useCases.backup.importJson.execute(
      USER_A,
      legacyV10Payload,
    );
    expect(importedV10.counts.marketFundSheets).toBe(0);
    expect(importedV10.counts.marketFundMonthlyQuotes).toBe(0);
    expect(
      await container.repositories.marketFundSheets.countByUser(USER_A),
    ).toBe(0);
    expect(
      await container.repositories.marketFundMonthlyQuotes.countByUser(USER_A),
    ).toBe(0);
  });
});
