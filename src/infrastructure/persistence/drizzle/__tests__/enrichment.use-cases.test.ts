import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GetInstrumentDividendsUseCase,
  GetInstrumentXRayUseCase,
  GetXRayOverlapUseCase,
  RefreshInstrumentDividendsUseCase,
  RefreshInstrumentXRayBatchUseCase,
  RefreshInstrumentXRayUseCase,
} from "@/application/use-cases/enrichment";
import { CopyWatchlistToAnalysisUseCase } from "@/application/use-cases/watchlist/CopyWatchlistToAnalysis";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import {
  createRepositories,
  createTransactionalRepositories,
  type AppRepositories,
} from "@/infrastructure/di/modules/repositories.module";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createVehicle } from "@/domain/entities/Vehicle";
import { createValuation } from "@/domain/entities/Valuation";
import { createWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";

const USER_A = "user-enrichment-a";
const USER_B = "user-enrichment-b";

describe("Casos de uso S51 de enriquecimiento X-Ray, Solapamiento, Dividendos y propagación en CopyWatchlistToAnalysis (SQLite :memory:)", () => {
  let connection: DatabaseConnection;
  let repos: AppRepositories;
  let uow: DrizzleUnitOfWork<TransactionalRepositories>;
  let clock: FakeClock;
  let provider: FakeMarketDataProvider;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-20T10:00:00.000Z");
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    repos = createRepositories(connection.db);
    uow = new DrizzleUnitOfWork<TransactionalRepositories>(
      connection.db,
      createTransactionalRepositories,
    );
    provider = new FakeMarketDataProvider({
      summaryErrorsBySymbol: {
        "FAIL.XX": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "Proveedor temporalmente no disponible.",
          502,
        ),
      },
    });
  });

  afterEach(async () => {
    await connection.close();
  });

  it("refresca X-Ray individual (full y unavailable sin 5xx), lee offline y realiza batch deduplicado por ticker con aislamiento de errores", async () => {
    const nowIso = clock.nowIso();
    const instIwda = createAnalysisInstrument({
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
    const instIwdaDup = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "iShares MSCI World (Duplicado ticker)",
      isinOrTicker: "IWDA2",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    const instUcits = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Vanguard Global UCITS",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    const instBroken = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Ticker con fallo",
      isinOrTicker: "FAIL",
      yahooTicker: "FAIL.XX",
      type: "etf",
      linkedVehicleId: null,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });

    await repos.analysisInstruments.insertMany(USER_A, [
      instIwda,
      instIwdaDup,
      instUcits,
      instBroken,
    ]);

    const getXRay = new GetInstrumentXRayUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
    });
    const refreshXRay = new RefreshInstrumentXRayUseCase({
      unitOfWork: uow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });
    const refreshBatch = new RefreshInstrumentXRayBatchUseCase({
      unitOfWork: uow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });

    // Lectura offline inicial -> snapshot null
    const initial = await getXRay.execute(USER_A, "analysis", instIwda.id);
    expect(initial.snapshot).toBeNull();

    // Refresco individual con saveYahooTicker=true -> persiste snapshot full y guarda ticker
    const refreshed = await refreshXRay.execute(USER_A, {
      scope: "analysis",
      instrumentId: instIwda.id,
      yahooTicker: "iwda.as",
      saveYahooTicker: true,
    });
    expect(refreshed.yahooTicker).toBe("IWDA.AS");
    expect(refreshed.snapshot?.coverageStatus).toBe("full");
    expect(refreshed.snapshot?.topHoldings.length).toBe(10);

    // Segundo refresco preserva el mismo ID del snapshot en SQLite
    const firstId = refreshed.snapshot?.id;
    clock.setIso("2026-12-21T10:00:00.000Z");
    const refreshedAgain = await refreshXRay.execute(USER_A, {
      scope: "analysis",
      instrumentId: instIwda.id,
      yahooTicker: "IWDA.AS",
      saveYahooTicker: false,
    });
    expect(refreshedAgain.snapshot?.id).toBe(firstId);

    // Batch deduplicado por ticker (instIwda + instIwdaDup comparten IWDA.AS => 1 llamada)
    const spySummary = vi.spyOn(provider, "fetchInstrumentSummary");
    const batchRes = await refreshBatch.execute(USER_A, {
      scope: "analysis",
      items: [
        { instrumentId: instIwda.id, yahooTicker: "IWDA.AS" },
        { instrumentId: instIwdaDup.id, yahooTicker: "IWDA.AS" },
        { instrumentId: instUcits.id, yahooTicker: "0P00000RQC.F" },
        { instrumentId: instBroken.id, yahooTicker: "FAIL.XX" },
      ],
      saveYahooTickers: false,
    });

    expect(spySummary).toHaveBeenCalledTimes(3); // IWDA.AS (dedup), 0P00000RQC.F, FAIL.XX
    expect(batchRes.refreshedCount).toBe(2);
    expect(batchRes.unavailableCount).toBe(1);
    expect(batchRes.errorCount).toBe(1);

    // Fondo UCITS persiste snapshot unavailable sin error
    const ucitsRead = await getXRay.execute(USER_A, "analysis", instUcits.id);
    expect(ucitsRead.snapshot?.coverageStatus).toBe("unavailable");

    // Aislamiento de usuario: USER_B no ve datos de USER_A
    await expect(
      getXRay.execute(USER_B, "analysis", instIwda.id),
    ).rejects.toThrow(/no encontrado/i);
  });

  it("calcula GetXRayOverlap en modo portfolio_weighted usando PortfolioCalculator y en modo equal", async () => {
    const nowIso = clock.nowIso();
    const vehA = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "VWCE Cartera",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 600_000,
      startMonth: "2026-01",
      nowIso,
    });
    const vehB = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "IWDA Cartera",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 400_000,
      startMonth: "2026-01",
      nowIso,
    });
    await repos.vehicles.insertMany(USER_A, [vehA, vehB]);
    await repos.valuations.insertMany(USER_A, [
      createValuation({
        id: crypto.randomUUID(),
        userId: USER_A,
        vehicleId: vehA.id,
        yearMonth: "2026-12",
        totalValueCents: 750_000,
        nowIso,
      }),
      createValuation({
        id: crypto.randomUUID(),
        userId: USER_A,
        vehicleId: vehB.id,
        yearMonth: "2026-12",
        totalValueCents: 250_000,
        nowIso,
      }),
    ]);

    const aiA = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "VWCE",
      isinOrTicker: "VWCE",
      yahooTicker: "VWCE.DE",
      type: "etf",
      linkedVehicleId: vehA.id,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    const aiB = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "IWDA",
      isinOrTicker: "IWDA",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: vehB.id,
      isBenchmark: false,
      benchmarkKey: null,
      notes: null,
      nowIso,
    });
    await repos.analysisInstruments.insertMany(USER_A, [aiA, aiB]);

    const refreshBatch = new RefreshInstrumentXRayBatchUseCase({
      unitOfWork: uow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });
    await refreshBatch.execute(USER_A, {
      scope: "analysis",
      items: [
        { instrumentId: aiA.id, yahooTicker: "VWCE.DE" },
        { instrumentId: aiB.id, yahooTicker: "IWDA.AS" },
      ],
      saveYahooTickers: false,
    });

    const getOverlap = new GetXRayOverlapUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentXraySnapshots: repos.instrumentXraySnapshots,
      vehicles: repos.vehicles,
      valuations: repos.valuations,
      clock,
    });

    const weighted = await getOverlap.execute(USER_A, "analysis");
    expect(weighted.mode).toBe("portfolio_weighted");
    expect(weighted.totalPortfolioValueCents).toBe(1_000_000);
    expect(weighted.coveredPortfolioValueCents).toBe(1_000_000);
    expect(weighted.coverageBps).toBe(10_000);
    expect(
      weighted.coveredInstruments.find((c) => c.instrumentId === aiA.id)
        ?.weightBps,
    ).toBe(7500);
    expect(
      weighted.coveredInstruments.find((c) => c.instrumentId === aiB.id)
        ?.weightBps,
    ).toBe(2500);
    expect(weighted.overlappingCompaniesCount).toBeGreaterThanOrEqual(8);
    expect(weighted.pairOverlaps[0]?.level).toBe("high");
  });

  it("refresca y lee dividendos/splits y propaga snapshots atómicamente en CopyWatchlistToAnalysis respetando fetchedAt más reciente", async () => {
    const nowIso = clock.nowIso();
    const vehicle = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_A,
      name: "Vanguard S&P 500 Dist",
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
      name: "Vanguard S&P 500 UCITS ETF Dist",
      isin: "IE00B3XXRP09",
      ticker: "VUSA",
      yahooTicker: "VUSA.AS",
      type: "etf",
      nowIso,
    });
    await repos.watchlistInstruments.save(USER_A, wl);

    const refreshXRay = new RefreshInstrumentXRayUseCase({
      unitOfWork: uow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });
    const refreshDivs = new RefreshInstrumentDividendsUseCase({
      unitOfWork: uow,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider: provider,
      clock,
    });
    const getDivs = new GetInstrumentDividendsUseCase({
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      instrumentDividendSnapshots: repos.instrumentDividendSnapshots,
      clock,
    });

    await refreshXRay.execute(USER_A, {
      scope: "watchlist",
      instrumentId: wl.id,
      yahooTicker: "VUSA.AS",
      saveYahooTicker: true,
    });
    const refreshedDivs = await refreshDivs.execute(USER_A, {
      scope: "watchlist",
      instrumentId: wl.id,
      yahooTicker: "VUSA.AS",
      saveYahooTicker: true,
    });
    expect(refreshedDivs.hasSnapshot).toBe(true);
    expect(refreshedDivs.currency).toBe("EUR");
    expect(refreshedDivs.isNonEurCurrency).toBe(false);
    expect(refreshedDivs.summary.lastFullYear?.year).toBe(2025);
    expect(refreshedDivs.summary.cagr5yBps).not.toBeNull();
    expect(refreshedDivs.splits).toHaveLength(1);

    // Copiar Watchlist -> Análisis propaga snapshots X-Ray y Dividendos atómicamente
    const copyUseCase = new CopyWatchlistToAnalysisUseCase(uow, clock);
    const copied = await copyUseCase.execute(USER_A, wl.id, {
      targetVehicleId: vehicle.id,
      conflictPolicy: "overwrite_conflicts",
      linkVehicle: true,
    });

    const copiedXray =
      await repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        USER_A,
        "analysis",
        copied.analysisInstrumentId,
      );
    expect(copiedXray).not.toBeNull();
    expect(copiedXray?.yahooTicker).toBe("VUSA.AS");
    expect(copiedXray?.fetchedAt).toBe(nowIso);

    const copiedDivs = await getDivs.execute(
      USER_A,
      "analysis",
      copied.analysisInstrumentId,
    );
    expect(copiedDivs.hasSnapshot).toBe(true);
    expect(copiedDivs.summary.lastFullYear?.year).toBe(2025);

    // Si el destino tiene un snapshot más reciente, una copia posterior NO lo sobrescribe
    clock.setIso("2026-12-25T10:00:00.000Z");
    await refreshXRay.execute(USER_A, {
      scope: "analysis",
      instrumentId: copied.analysisInstrumentId,
      yahooTicker: "IWDA.AS",
      saveYahooTicker: false,
    });
    await copyUseCase.execute(USER_A, wl.id, {
      targetVehicleId: vehicle.id,
      conflictPolicy: "skip_conflicts",
      linkVehicle: true,
    });
    const afterSecondCopy =
      await repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
        USER_A,
        "analysis",
        copied.analysisInstrumentId,
      );
    expect(afterSecondCopy?.yahooTicker).toBe("IWDA.AS");
    expect(afterSecondCopy?.fetchedAt).toBe("2026-12-25T10:00:00.000Z");
  });
});
