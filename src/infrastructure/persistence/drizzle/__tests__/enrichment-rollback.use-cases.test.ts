import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  RefreshInstrumentDividendsUseCase,
  RefreshInstrumentXRayBatchUseCase,
  RefreshInstrumentXRayUseCase,
  type RefreshInstrumentDividendsRepositories,
  type RefreshInstrumentXRayBatchRepositories,
  type RefreshInstrumentXRayRepositories,
} from "@/application/use-cases/enrichment";
import {
  CopyWatchlistToAnalysisUseCase,
  type CopyWatchlistToAnalysisRepositories,
} from "@/application/use-cases/watchlist/CopyWatchlistToAnalysis";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { createVehicle } from "@/domain/entities/Vehicle";
import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { createWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createRepositories,
  createTransactionalRepositories,
  type AppRepositories,
} from "@/infrastructure/di/modules/repositories.module";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_A = "user-enrichment-rollback-a";

describe("Rollback real UnitOfWork en operaciones compuestas de Spec 19 (SQLite :memory:)", () => {
  let connection: DatabaseConnection;
  let repos: AppRepositories;
  let clock: FakeClock;
  let provider: FakeMarketDataProvider;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-20T10:00:00.000Z");
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    repos = createRepositories(connection.db);
    provider = new FakeMarketDataProvider();
  });

  afterEach(async () => {
    await connection.close();
  });

  it("RefreshInstrumentXRay hace rollback completo del yahooTicker guardado si falla el upsert del snapshot", async () => {
    const nowIso = clock.nowIso();
    const inst = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "iShares MSCI World",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: null,
      type: "etf",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    await repos.analysisInstruments.save(USER_A, inst);

    const failingUow = new DrizzleUnitOfWork<RefreshInstrumentXRayRepositories>(
      connection.db,
      (tx) => {
        const txRepos = createTransactionalRepositories(tx);
        return {
          analysisInstruments: txRepos.analysisInstruments,
          watchlistInstruments: txRepos.watchlistInstruments,
          instrumentXraySnapshots: {
            findByScopeAndInstrumentId: (u, s, id) =>
              txRepos.instrumentXraySnapshots.findByScopeAndInstrumentId(
                u,
                s,
                id,
              ),
            upsert: async () => {
              throw new Error("Fallo controlado en upsert de snapshot X-Ray");
            },
          },
        };
      },
    );

    const useCase = new RefreshInstrumentXRayUseCase({
      unitOfWork: failingUow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });

    await expect(
      useCase.execute(USER_A, {
        scope: "analysis",
        instrumentId: inst.id,
        yahooTicker: "IWDA.AS",
        saveYahooTicker: true,
      }),
    ).rejects.toThrow("Fallo controlado en upsert de snapshot X-Ray");

    // El ticker no quedó mutado y no existe snapshot parcial
    const reloaded = await repos.analysisInstruments.findById(USER_A, inst.id);
    expect(reloaded?.yahooTicker).toBeNull();
    expect(await repos.instrumentXraySnapshots.countByUser(USER_A)).toBe(0);
  });

  it("RefreshInstrumentXRayBatch hace rollback completo si falla el 2.º ítem tras persistir el 1.er snapshot y ticker", async () => {
    const nowIso = clock.nowIso();
    const instA = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "VWCE",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: null,
      type: "etf",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    const instB = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "IWDA",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: null,
      type: "etf",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    await repos.analysisInstruments.insertMany(USER_A, [instA, instB]);

    let upsertCalls = 0;
    const failingUow =
      new DrizzleUnitOfWork<RefreshInstrumentXRayBatchRepositories>(
        connection.db,
        (tx) => {
          const txRepos = createTransactionalRepositories(tx);
          return {
            analysisInstruments: txRepos.analysisInstruments,
            watchlistInstruments: txRepos.watchlistInstruments,
            instrumentXraySnapshots: {
              findByScopeAndInstrumentIds: (u, s, ids) =>
                txRepos.instrumentXraySnapshots.findByScopeAndInstrumentIds(
                  u,
                  s,
                  ids,
                ),
              upsert: async (u, snap) => {
                upsertCalls += 1;
                if (upsertCalls === 2) {
                  throw new Error("Fallo controlado en 2.º snapshot del lote");
                }
                await txRepos.instrumentXraySnapshots.upsert(u, snap);
              },
            },
          };
        },
      );

    const useCase = new RefreshInstrumentXRayBatchUseCase({
      unitOfWork: failingUow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });

    await expect(
      useCase.execute(USER_A, {
        scope: "analysis",
        items: [
          { instrumentId: instA.id, yahooTicker: "VWCE.DE" },
          { instrumentId: instB.id, yahooTicker: "IWDA.AS" },
        ],
        saveYahooTickers: true,
      }),
    ).rejects.toThrow("Fallo controlado en 2.º snapshot del lote");

    expect(upsertCalls).toBe(2);
    expect(await repos.instrumentXraySnapshots.countByUser(USER_A)).toBe(0);
    expect(
      (await repos.analysisInstruments.findById(USER_A, instA.id))?.yahooTicker,
    ).toBeNull();
    expect(
      (await repos.analysisInstruments.findById(USER_A, instB.id))?.yahooTicker,
    ).toBeNull();
  });

  it("RefreshInstrumentDividends hace rollback completo del yahooTicker guardado si falla el upsert del snapshot", async () => {
    const nowIso = clock.nowIso();
    const wl = createWatchlistInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Vanguard S&P 500 Dist",
      type: "etf",
      yahooTicker: null,
      nowIso,
    });
    await repos.watchlistInstruments.save(USER_A, wl);

    const failingUow =
      new DrizzleUnitOfWork<RefreshInstrumentDividendsRepositories>(
        connection.db,
        (tx) => {
          const txRepos = createTransactionalRepositories(tx);
          return {
            analysisInstruments: txRepos.analysisInstruments,
            watchlistInstruments: txRepos.watchlistInstruments,
            instrumentDividendSnapshots: {
              findByScopeAndInstrumentId: (u, s, id) =>
                txRepos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
                  u,
                  s,
                  id,
                ),
              upsert: async () => {
                throw new Error(
                  "Fallo controlado en upsert de snapshot de dividendos",
                );
              },
            },
          };
        },
      );

    const useCase = new RefreshInstrumentDividendsUseCase({
      unitOfWork: failingUow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });

    await expect(
      useCase.execute(USER_A, {
        scope: "watchlist",
        instrumentId: wl.id,
        yahooTicker: "VUSA.AS",
        saveYahooTicker: true,
      }),
    ).rejects.toThrow("Fallo controlado en upsert de snapshot de dividendos");

    const reloaded = await repos.watchlistInstruments.findById(USER_A, wl.id);
    expect(reloaded?.yahooTicker).toBeNull();
    expect(await repos.instrumentDividendSnapshots.countByUser(USER_A)).toBe(0);
  });

  it("CopyWatchlistToAnalysis hace rollback completo si falla la propagación del snapshot de dividendos tras copiar instrumento, retornos y X-Ray", async () => {
    const nowIso = clock.nowIso();
    const vehicle = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "VUSA Cartera",
      isinOrTicker: "IE00B3XXRP09",
      yahooTicker: "VUSA.AS",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 300_000,
      startMonth: "2026-01",
      nowIso,
    });
    await repos.vehicles.save(USER_A, vehicle);

    const wl = createWatchlistInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Vanguard S&P 500 Dist",
      isin: "IE00B3XXRP09",
      yahooTicker: "VUSA.AS",
      type: "etf",
      nowIso,
    });
    await repos.watchlistInstruments.save(USER_A, wl);
    await repos.watchlistAnnualReturns.upsert(
      USER_A,
      createWatchlistAnnualReturn({
        id: crypto.randomUUID(),
        userId: USER_A,
        instrumentId: wl.id,
        year: 2025,
        returnBps: 1850,
        source: "manual",
        updatedAt: nowIso,
      }),
    );
    await repos.instrumentXraySnapshots.upsert(
      USER_A,
      createInstrumentXRaySnapshot({
        id: crypto.randomUUID(),
        userId: USER_A,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wl.id,
        yahooTicker: "VUSA.AS",
        coverageStatus: "full",
        stockBps: 9900,
        topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 700 }],
        sectorWeights: [{ sector: "technology", weightBps: 3100 }],
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );
    await repos.instrumentDividendSnapshots.upsert(
      USER_A,
      createInstrumentDividendSnapshot({
        id: crypto.randomUUID(),
        userId: USER_A,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wl.id,
        yahooTicker: "VUSA.AS",
        currency: "EUR",
        fromDate: "2020-01-01",
        toDate: "2026-12-20",
        dividends: [{ date: "2025-12-18", amount: "0.605" }],
        splits: [],
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );

    const failingUow =
      new DrizzleUnitOfWork<CopyWatchlistToAnalysisRepositories>(
        connection.db,
        (tx) => {
          const txRepos = createTransactionalRepositories(tx);
          return {
            watchlistInstruments: txRepos.watchlistInstruments,
            watchlistAnnualReturns: txRepos.watchlistAnnualReturns,
            watchlistMonthlyReturns: txRepos.watchlistMonthlyReturns,
            vehicles: txRepos.vehicles,
            analysisInstruments: txRepos.analysisInstruments,
            instrumentAnnualReturns: txRepos.instrumentAnnualReturns,
            instrumentMonthlyReturns: txRepos.instrumentMonthlyReturns,
            instrumentXraySnapshots: txRepos.instrumentXraySnapshots,
            instrumentDividendSnapshots: {
              findByScopeAndInstrumentId: (u, s, id) =>
                txRepos.instrumentDividendSnapshots.findByScopeAndInstrumentId(
                  u,
                  s,
                  id,
                ),
              upsert: async () => {
                throw new Error(
                  "Fallo controlado al copiar snapshot de dividendos",
                );
              },
            },
          };
        },
      );

    const copyUseCase = new CopyWatchlistToAnalysisUseCase(failingUow, clock);
    await expect(
      copyUseCase.execute(USER_A, wl.id, {
        targetVehicleId: vehicle.id,
        conflictPolicy: "overwrite_conflicts",
        linkVehicle: true,
      }),
    ).rejects.toThrow("Fallo controlado al copiar snapshot de dividendos");

    // Rollback total: ningún instrumento, retorno ni snapshot creado en análisis
    expect(await repos.analysisInstruments.countByUser(USER_A)).toBe(0);
    expect(await repos.instrumentAnnualReturns.countByUser(USER_A)).toBe(0);
    expect(
      await repos.instrumentXraySnapshots.findByScope(USER_A, "analysis"),
    ).toHaveLength(0);
    expect(
      await repos.instrumentDividendSnapshots.findByScope(USER_A, "analysis"),
    ).toHaveLength(0);
    // Watchlist original permanece intacto
    expect(
      (await repos.watchlistInstruments.findById(USER_A, wl.id))
        ?.linkedVehicleId,
    ).toBeNull();
  });
});
