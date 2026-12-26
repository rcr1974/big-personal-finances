import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { createWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import {
  instrumentDividendSnapshots,
  instrumentXraySnapshots,
} from "@/infrastructure/persistence/drizzle/schema";

const USER_A = "user-a";
const USER_B = "user-b";
const NOW_ISO = "2026-11-15T10:00:00.000Z";
const LATER_ISO = "2026-11-16T12:00:00.000Z";

describe("Repositorios Drizzle de snapshots X-Ray y Dividendos + Watchlist +4 (Spec 19 — S49)", () => {
  let connection: DatabaseConnection;
  let analysisRepo: DrizzleAnalysisInstrumentRepository;
  let watchlistRepo: DrizzleWatchlistInstrumentRepository;
  let xrayRepo: DrizzleInstrumentXRaySnapshotRepository;
  let dividendRepo: DrizzleInstrumentDividendSnapshotRepository;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    analysisRepo = new DrizzleAnalysisInstrumentRepository(connection.db);
    watchlistRepo = new DrizzleWatchlistInstrumentRepository(connection.db);
    xrayRepo = new DrizzleInstrumentXRaySnapshotRepository(connection.db);
    dividendRepo = new DrizzleInstrumentDividendSnapshotRepository(
      connection.db,
    );
  });

  afterEach(async () => {
    await connection.close();
  });

  it("persiste y actualiza category, aumMillions, aumCurrency y dividendYieldBps en Watchlist", async () => {
    const inst = createWatchlistInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "Vanguard FTSE All-World",
      type: "etf",
      yahooTicker: "VWCE.DE",
      category: "Renta Variable Global",
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      nowIso: NOW_ISO,
    });
    await watchlistRepo.save(USER_A, inst);

    const loaded = await watchlistRepo.findById(USER_A, inst.id);
    expect(loaded?.category).toBe("Renta Variable Global");
    expect(loaded?.aumMillions).toBe(29450);
    expect(loaded?.aumCurrency).toBe("EUR");
    expect(loaded?.dividendYieldBps).toBe(165);

    await watchlistRepo.update(USER_A, {
      ...inst,
      category: "Global Blend",
      aumMillions: 31000,
      aumCurrency: "USD",
      dividendYieldBps: 170,
      updatedAt: LATER_ISO,
    });

    const updated = await watchlistRepo.findById(USER_A, inst.id);
    expect(updated?.category).toBe("Global Blend");
    expect(updated?.aumMillions).toBe(31000);
    expect(updated?.aumCurrency).toBe("USD");
    expect(updated?.dividendYieldBps).toBe(170);
  });

  it("soporta upsert atómico por scope, findByScope*, aislamiento userId y ON DELETE CASCADE en X-Ray y Dividendos", async () => {
    const analysisA = createAnalysisInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "VWCE Análisis",
      type: "etf",
      yahooTicker: "VWCE.DE",
      nowIso: NOW_ISO,
    });
    const watchlistA = createWatchlistInstrument({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_A,
      name: "VUSA Watchlist",
      type: "etf",
      yahooTicker: "VUSA.AS",
      nowIso: NOW_ISO,
    });
    const analysisB = createAnalysisInstrument({
      id: "33333333-3333-4333-8333-333333333333",
      userId: USER_B,
      name: "VWCE B",
      type: "etf",
      yahooTicker: "VWCE.DE",
      nowIso: NOW_ISO,
    });

    await analysisRepo.save(USER_A, analysisA);
    await watchlistRepo.save(USER_A, watchlistA);
    await analysisRepo.save(USER_B, analysisB);

    const xrayA1 = createInstrumentXRaySnapshot({
      id: "44444444-4444-4444-8444-444444444444",
      userId: USER_A,
      scope: "analysis",
      analysisInstrumentId: analysisA.id,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "partial",
      stockBps: 9800,
      topHoldings: [],
      sectorWeights: [{ sector: "technology", weightBps: 2400 }],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await xrayRepo.upsert(USER_A, xrayA1);

    // Segundo upsert sobre el mismo instrumento actualiza sin duplicar
    const xrayA1Updated = createInstrumentXRaySnapshot({
      ...xrayA1,
      id: "55555555-5555-4555-8555-555555555555",
      coverageStatus: "full",
      peHundredths: 2145,
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 425 }],
      fetchedAt: LATER_ISO,
      updatedAt: LATER_ISO,
    });
    await xrayRepo.upsert(USER_A, xrayA1Updated);

    const xrayB = createInstrumentXRaySnapshot({
      id: "66666666-6666-4666-8666-666666666666",
      userId: USER_B,
      scope: "analysis",
      analysisInstrumentId: analysisB.id,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "unavailable",
      topHoldings: [],
      sectorWeights: [],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await xrayRepo.upsert(USER_B, xrayB);

    expect(await xrayRepo.countByUser(USER_A)).toBe(1);
    expect(await xrayRepo.countByUser(USER_B)).toBe(1);

    const foundXray = await xrayRepo.findByScopeAndInstrumentId(
      USER_A,
      "analysis",
      analysisA.id,
    );
    expect(foundXray?.coverageStatus).toBe("full");
    expect(foundXray?.peHundredths).toBe(2145);
    expect(foundXray?.topHoldings).toHaveLength(1);

    const byIds = await xrayRepo.findByScopeAndInstrumentIds(USER_A, "analysis", [
      analysisA.id,
      analysisB.id,
    ]);
    expect(byIds).toHaveLength(1);

    // Dividendos upsert + update
    const divA = createInstrumentDividendSnapshot({
      id: "77777777-7777-4777-8777-777777777777",
      userId: USER_A,
      scope: "watchlist",
      analysisInstrumentId: null,
      watchlistInstrumentId: watchlistA.id,
      yahooTicker: "VUSA.AS",
      currency: "EUR",
      fromDate: "2020-01-01",
      toDate: "2026-11-15",
      dividends: [{ date: "2025-06-18", amount: "0.582" }],
      splits: [
        { date: "2022-06-06", numerator: 2, denominator: 1, splitRatio: "2:1" },
      ],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await dividendRepo.upsert(USER_A, divA);
    await dividendRepo.upsert(USER_A, {
      ...divA,
      id: "88888888-8888-4888-8888-888888888888",
      dividends: [
        { date: "2025-06-18", amount: "0.582" },
        { date: "2025-12-18", amount: "0.605" },
      ],
      updatedAt: LATER_ISO,
    });

    const foundDiv = await dividendRepo.findByScopeAndInstrumentId(
      USER_A,
      "watchlist",
      watchlistA.id,
    );
    expect(foundDiv?.dividends).toHaveLength(2);
    expect(foundDiv?.splits).toHaveLength(1);
    expect(await dividendRepo.countByUser(USER_A)).toBe(1);

    // ON DELETE CASCADE al borrar instrumento de Análisis y Watchlist
    await analysisRepo.delete(USER_A, analysisA.id);
    expect(await xrayRepo.countByUser(USER_A)).toBe(0);
    expect(await xrayRepo.countByUser(USER_B)).toBe(1);

    await watchlistRepo.delete(USER_A, watchlistA.id);
    expect(await dividendRepo.countByUser(USER_A)).toBe(0);
  });

  it("impide duplicar snapshots por (user_id, analysis_instrument_id) y (user_id, watchlist_instrument_id) a nivel SQLite", async () => {
    const analysisA = createAnalysisInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "VWCE",
      type: "etf",
      nowIso: NOW_ISO,
    });
    const watchlistA = createWatchlistInstrument({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_A,
      name: "VUSA",
      type: "etf",
      nowIso: NOW_ISO,
    });
    await analysisRepo.save(USER_A, analysisA);
    await watchlistRepo.save(USER_A, watchlistA);

    await connection.db.insert(instrumentXraySnapshots).values({
      id: "xr-1",
      userId: USER_A,
      scope: "analysis",
      analysisInstrumentId: analysisA.id,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await expect(
      connection.db.insert(instrumentXraySnapshots).values({
        id: "xr-dup",
        userId: USER_A,
        scope: "analysis",
        analysisInstrumentId: analysisA.id,
        watchlistInstrumentId: null,
        yahooTicker: "VWCE.DE",
        coverageStatus: "full",
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).rejects.toThrow();

    await connection.db.insert(instrumentDividendSnapshots).values({
      id: "dv-1",
      userId: USER_A,
      scope: "watchlist",
      analysisInstrumentId: null,
      watchlistInstrumentId: watchlistA.id,
      yahooTicker: "VUSA.AS",
      fromDate: "2020-01-01",
      toDate: "2026-01-01",
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await expect(
      connection.db.insert(instrumentDividendSnapshots).values({
        id: "dv-dup",
        userId: USER_A,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: watchlistA.id,
        yahooTicker: "VUSA.AS",
        fromDate: "2020-01-01",
        toDate: "2026-01-01",
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).rejects.toThrow();

    expect(
      await connection.db
        .select()
        .from(instrumentXraySnapshots)
        .where(eq(instrumentXraySnapshots.userId, USER_A)),
    ).toHaveLength(1);
  });
});
