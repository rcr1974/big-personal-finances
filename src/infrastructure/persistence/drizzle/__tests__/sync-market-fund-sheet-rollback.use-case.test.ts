import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";

const USER_ID = "local-user";
const INITIAL_ISO = "2026-12-15T10:00:00.000Z";
const RETRY_ISO = "2026-12-20T12:00:00.000Z";

describe("SyncMarketFundSheetUseCase — atomicidad UnitOfWork y recuperación de estado", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock(INITIAL_ISO);
    provider = new FakeMarketDataProvider();
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
      migrate: true,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("revierte atómicamente todas las tablas propagadas y deja syncStatus='error' (nunca 'syncing') si falla a mitad del UnitOfWork", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard All-World Cartera",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 1_000_000,
      startMonth: "2025-01",
    });
    const analysisIndex = await container.useCases.instruments.create.execute(
      USER_ID,
      {
        name: "Índice All-World Referencia",
        isinOrTicker: "VWCE",
        yahooTicker: "VWCE.DE",
        type: "index",
      },
    );
    const watchlistItem = await container.useCases.watchlist.create.execute(
      USER_ID,
      {
        name: "VWCE Watchlist",
        isin: "IE00BK5BQT80",
        yahooTicker: "VWCE.DE",
        type: "etf",
      },
    );

    // 1. Primera sincronización exitosa en INITIAL_ISO
    const firstSync =
      await container.useCases.marketData.syncMarketFundSheet.execute(USER_ID, {
        yahooTicker: "VWCE.DE",
        forceRefresh: true,
      });
    expect(firstSync.sheet.syncStatus).toBe("ready");
    expect(firstSync.sheet.fetchedAt).toBe(INITIAL_ISO);
    expect(firstSync.monthlyQuotesCount).toBeGreaterThan(0);

    const quotesBefore =
      await container.repositories.marketFundMonthlyQuotes.findByTicker(
        USER_ID,
        "VWCE.DE",
      );
    const xrayBefore =
      await container.repositories.instrumentXraySnapshots.findByScopeAndInstrumentId(
        USER_ID,
        "vehicle",
        vehicle.id,
      );
    const dividendsBefore =
      await container.repositories.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        USER_ID,
        "analysis",
        analysisIndex.id,
      );
    const analysisMonthlyBefore =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_ID,
        analysisIndex.id,
      );
    const watchlistMonthlyBefore =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_ID,
        watchlistItem.id,
      );

    expect(xrayBefore?.fetchedAt).toBe(INITIAL_ISO);
    expect(dividendsBefore?.fetchedAt).toBe(INITIAL_ISO);
    expect(analysisMonthlyBefore.length).toBeGreaterThan(0);
    expect(watchlistMonthlyBefore.length).toBeGreaterThan(0);

    // 2. Instalar trigger SQLite que aborta a mitad de la propagación (tras upsert de sheet, quotes, xray y dividends)
    clock.setIso(RETRY_ISO);
    await container.db.run(
      sql.raw(`
        CREATE TRIGGER abort_sync_mid_propagation
        BEFORE INSERT ON instrument_monthly_returns
        BEGIN
          SELECT RAISE(ABORT, 'simulated mid-propagation sqlite failure');
        END;
      `),
    );

    // 3. El refresco forzado debe fallar, revertir todo el UnitOfWork y marcar error (no dejar 'syncing')
    await expect(
      container.useCases.marketData.syncMarketFundSheet.execute(USER_ID, {
        yahooTicker: "VWCE.DE",
        forceRefresh: true,
      }),
    ).rejects.toThrow();

    const sheetAfter =
      await container.repositories.marketFundSheets.findByTicker(
        USER_ID,
        "VWCE.DE",
      );
    expect(sheetAfter).not.toBeNull();
    expect(sheetAfter?.syncStatus).toBe("error");
    expect(sheetAfter?.syncError).not.toBeNull();
    expect(sheetAfter?.fetchedAt).toBe(INITIAL_ISO);
    expect(sheetAfter?.shortName).toBe(firstSync.sheet.shortName);

    // Rollback íntegro de todas las escrituras previas dentro de la transacción
    const quotesAfter =
      await container.repositories.marketFundMonthlyQuotes.findByTicker(
        USER_ID,
        "VWCE.DE",
      );
    const xrayAfter =
      await container.repositories.instrumentXraySnapshots.findByScopeAndInstrumentId(
        USER_ID,
        "vehicle",
        vehicle.id,
      );
    const dividendsAfter =
      await container.repositories.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        USER_ID,
        "analysis",
        analysisIndex.id,
      );
    const analysisMonthlyAfter =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_ID,
        analysisIndex.id,
      );
    const watchlistMonthlyAfter =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_ID,
        watchlistItem.id,
      );

    expect(quotesAfter.map((q) => [q.yearMonth, q.closePrice])).toEqual(
      quotesBefore.map((q) => [q.yearMonth, q.closePrice]),
    );
    expect(xrayAfter?.fetchedAt).toBe(INITIAL_ISO);
    expect(dividendsAfter?.fetchedAt).toBe(INITIAL_ISO);
    expect(analysisMonthlyAfter.map((r) => [r.yearMonth, r.returnBps])).toEqual(
      analysisMonthlyBefore.map((r) => [r.yearMonth, r.returnBps]),
    );
    expect(
      watchlistMonthlyAfter.map((r) => [r.yearMonth, r.returnBps]),
    ).toEqual(watchlistMonthlyBefore.map((r) => [r.yearMonth, r.returnBps]));
  });

  it("deja syncStatus='error' y 0 cotizaciones si falla el UnitOfWork en la primera sincronización sin ficha previa", async () => {
    await container.db.run(
      sql.raw(`
        CREATE TRIGGER abort_first_sync_quotes
        BEFORE INSERT ON market_fund_monthly_quotes
        BEGIN
          SELECT RAISE(ABORT, 'simulated first sync quote failure');
        END;
      `),
    );

    await expect(
      container.useCases.marketData.syncMarketFundSheet.execute(USER_ID, {
        yahooTicker: "VWCE.DE",
        forceRefresh: true,
      }),
    ).rejects.toThrow();

    const sheetAfter =
      await container.repositories.marketFundSheets.findByTicker(
        USER_ID,
        "VWCE.DE",
      );
    expect(sheetAfter).not.toBeNull();
    expect(sheetAfter?.syncStatus).toBe("error");
    expect(sheetAfter?.syncError).not.toBeNull();
    expect(sheetAfter?.fetchedAt).toBeNull();

    const quotesAfter =
      await container.repositories.marketFundMonthlyQuotes.findByTicker(
        USER_ID,
        "VWCE.DE",
      );
    expect(quotesAfter).toEqual([]);
  });
});
