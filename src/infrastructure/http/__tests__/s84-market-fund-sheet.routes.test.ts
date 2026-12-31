import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SyncMarketFundSheetUseCase } from "@/application/use-cases/market-data/SyncMarketFundSheet";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { createVehicle } from "@/domain/entities/Vehicle";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { createTransactionalRepositories } from "@/infrastructure/di/modules/repositories.module";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  GetMarketFundSheetResponseSchema,
  SyncMarketFundSheetResponseSchema,
} from "@/shared/contracts/market-fund-sheet.contract";

const USER_ID = "local-user";
const JSON_HEADERS = () => authHeaders({ "Content-Type": "application/json" });

async function createTestAppWithProvider(
  marketDataProvider: MarketDataProvider,
  rateLimitMax?: number,
): Promise<{
  readonly container: AppContainer;
  readonly app: Hono<AppEnv>;
  readonly clock: FakeClock;
}> {
  const clock = new FakeClock("2026-12-20T10:00:00.000Z");
  const container = await createContainer({
    databaseUrl: ":memory:",
    clock,
    marketDataProvider,
  });
  const app = createApp({
    sessionToken: TEST_SESSION_TOKEN,
    container,
    ...(rateLimitMax !== undefined
      ? {
          rateLimit: {
            overrides: {
              market_data: { maxRequests: rateLimitMax, windowMs: 60_000 },
            },
          },
        }
      : {}),
  });
  return { container, app, clock };
}

function postSync(app: Hono<AppEnv>, body: Record<string, unknown>) {
  return app.request("/api/market-data/yahoo/fund-sheet/sync", {
    method: "POST",
    headers: JSON_HEADERS(),
    body: JSON.stringify(body),
  });
}

function getSheet(app: Hono<AppEnv>, ticker: string) {
  return app.request(`/api/market-data/fund-sheet/${ticker}`, {
    headers: authHeaders(),
  });
}

describe("Rutas HTTP S84: Ficha Unificada de Mercado y Sync Política 1.A", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let app: Hono<AppEnv>;
  let clock: FakeClock;

  beforeEach(async () => {
    provider = new FakeMarketDataProvider();
    const setup = await createTestAppWithProvider(provider);
    container = setup.container;
    app = setup.app;
    clock = setup.clock;
  });

  afterEach(async () => {
    await container.close();
  });

  it("ejecuta GET offline, sync completo con propagación y reusedCache idempotente (0 llamadas extra a Yahoo)", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "Vanguard All-World Cartera",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 1_000_000,
      startMonth: "2025-01",
    });
    const aiIndex = await container.useCases.instruments.create.execute(
      USER_ID,
      {
        name: "Índice All-World Referencia",
        isinOrTicker: "VWCE",
        yahooTicker: "VWCE.DE",
        type: "index",
      },
    );
    const wl = await container.useCases.watchlist.create.execute(USER_ID, {
      name: "VWCE Watchlist",
      isin: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      description: "Descripción editada manualmente por el usuario",
    });

    // 1. GET antes de sincronizar: 100% offline, exists=false y linkedEntities poblado
    const emptyRes = await getSheet(app, "vwce.de");
    expect(emptyRes.status).toBe(200);
    const emptyBody = GetMarketFundSheetResponseSchema.parse(
      await emptyRes.json(),
    );
    expect(emptyBody.exists).toBe(false);
    expect(emptyBody.sheet).toBeNull();
    expect(emptyBody.linkedEntities.vehicles).toHaveLength(1);
    expect(emptyBody.linkedEntities.analysisInstruments).toHaveLength(1);
    expect(emptyBody.linkedEntities.watchlistInstruments).toHaveLength(1);
    expect(provider.summaryCalls).toHaveLength(0);
    expect(provider.fullHistoryCalls).toHaveLength(0);

    // 2. POST sync completo
    const syncRes = await postSync(app, { yahooTicker: "vwce.de" });
    expect(syncRes.status).toBe(200);
    const syncBody = SyncMarketFundSheetResponseSchema.parse(
      await syncRes.json(),
    );
    expect(syncBody.reusedCache).toBe(false);
    expect(syncBody.sheet.yahooTicker).toBe("VWCE.DE");
    expect(syncBody.sheet.syncStatus).toBe("ready");
    expect(syncBody.sheet.morningstarOverallRating).toBe(5);
    expect(syncBody.sheet.equityMetrics?.peHundredths).toBe(2145);
    expect(syncBody.monthlyQuotesCount).toBe(72);
    expect(syncBody.propagated).toEqual({
      xrayTargetsUpdated: 3,
      dividendTargetsUpdated: 2,
      analysisInstrumentsUpdated: 1,
      watchlistInstrumentsUpdated: 1,
    });
    expect(provider.summaryCalls).toHaveLength(1);
    expect(provider.fullHistoryCalls).toHaveLength(1);

    // Perfil Watchlist rellena campos null y NO pisa description manual
    const updatedWl = await container.repositories.watchlistInstruments.findById(
      USER_ID,
      wl.id,
    );
    expect(updatedWl?.assetManager).toBe("Vanguard");
    expect(updatedWl?.terBps).toBe(22);
    expect(updatedWl?.description).toBe(
      "Descripción editada manualmente por el usuario",
    );

    // 3. GET posterior: 100% offline (sin nuevas llamadas al provider)
    const readyRes = await getSheet(app, "VWCE.DE");
    expect(readyRes.status).toBe(200);
    const readyBody = GetMarketFundSheetResponseSchema.parse(
      await readyRes.json(),
    );
    expect(readyBody.exists).toBe(true);
    expect(readyBody.monthlyQuotes).toHaveLength(72);
    expect(readyBody.yearRows.length).toBeGreaterThanOrEqual(6);
    expect(readyBody.coverageSummary.hasPerformance).toBe(true);
    expect(readyBody.coverageSummary.hasRiskStats).toBe(true);
    expect(readyBody.coverageSummary.hasEquityMetrics).toBe(true);
    expect(readyBody.coverageSummary.hasBondMetrics).toBe(false);
    expect(provider.summaryCalls).toHaveLength(1);
    expect(provider.fullHistoryCalls).toHaveLength(1);

    // 4. Segundo vehículo heredado con VWCE.DE + forceRefresh=false => reusedCache=true + hidratación local
    const vehicle2 = createVehicle({
      id: crypto.randomUUID(),
      userId: USER_ID,
      name: "VWCE Segundo Bróker",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 200_000,
      startMonth: "2026-01",
      nowIso: "2026-12-20T10:00:00.000Z",
    });
    await container.repositories.vehicles.save(USER_ID, vehicle2);

    const cachedRes = await postSync(app, {
      yahooTicker: "VWCE.DE",
      forceRefresh: false,
    });
    expect(cachedRes.status).toBe(200);
    const cachedBody = SyncMarketFundSheetResponseSchema.parse(
      await cachedRes.json(),
    );
    expect(cachedBody.reusedCache).toBe(true);
    expect(cachedBody.propagated.xrayTargetsUpdated).toBe(1);
    expect(provider.summaryCalls).toHaveLength(1);
    expect(provider.fullHistoryCalls).toHaveLength(1);

    const v2Xray =
      await container.repositories.instrumentXraySnapshots.findByVehicleId(
        USER_ID,
        vehicle2.id,
      );
    expect(v2Xray?.topHoldings.length).toBeGreaterThan(0);
    const v1Xray =
      await container.repositories.instrumentXraySnapshots.findByVehicleId(
        USER_ID,
        vehicle.id,
      );
    expect(v1Xray?.topHoldings.length).toBeGreaterThan(0);
    const aiMonthly =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_ID,
        aiIndex.id,
      );
    expect(aiMonthly).toHaveLength(72);
  });

  it("forceRefresh=true aplica Política 1.A: reemplaza Yahoo, conserva manual/manual_override/CSV y respeta aislamiento patrimonial", async () => {
    const account = await container.useCases.accounts.create.execute(USER_ID, {
      name: "Cuenta Bróker",
      institution: "DEGIRO",
      type: "broker_cash",
      initialBalanceCents: 2_000_000,
      startMonth: "2025-01",
    });
    const vehicle = await container.useCases.vehicles.create.execute(USER_ID, {
      name: "iShares MSCI World",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 500_000,
      startMonth: "2025-01",
      infoUnits: "50.0000",
      infoUnitPriceCents: 10_000,
    });
    await container.useCases.transactions.record.execute(USER_ID, {
      date: "2025-02-10",
      type: "buy",
      sourceAccountId: account.id,
      targetVehicleId: vehicle.id,
      amountCents: 100_000,
      notes: "Compra inicial",
    });
    await container.useCases.valuations.upsert.execute(
      USER_ID,
      vehicle.id,
      "2026-11",
      {
        totalValueCents: 685_000,
        infoUnits: "60.0000",
        infoUnitPriceCents: 11_417,
      },
    );

    const ai = await container.useCases.instruments.create.execute(USER_ID, {
      name: "IWDA Análisis",
      isinOrTicker: "IWDA",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: vehicle.id,
    });
    const wl = await container.useCases.watchlist.create.execute(USER_ID, {
      name: "IWDA Watchlist",
      isin: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
    });

    const vehicleBeforeSync = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(vehicleBeforeSync?.infoUnits).toBe("60.0000");

    expect((await postSync(app, { yahooTicker: "IWDA.AS" })).status).toBe(200);

    // Edición híbrida X-Ray (override en MSFT + 2 manuales + sectores manuales)
    await container.useCases.vehicles.saveXRay.execute(
      USER_ID,
      "vehicle",
      vehicle.id,
      {
        topHoldings: [
          { symbol: "AAPL", name: "Apple Inc.", weightBps: 480, source: "yahoo" },
          {
            symbol: "MSFT",
            name: "Microsoft Corp.",
            weightBps: 520,
            source: "manual_override",
            yahooWeightBps: 440,
          },
          {
            symbol: "ASML",
            name: "ASML Holding N.V.",
            weightBps: 150,
            source: "manual",
          },
          {
            symbol: "NOVO-B.CO",
            name: "Novo Nordisk A/S",
            weightBps: 120,
            source: "manual",
          },
        ],
        sectorWeights: [{ sector: "technology", weightBps: 3000 }],
        sectorWeightsSource: "manual",
      },
    );

    // Filas CSV/manual protegidas + filas yahoo_finance obsoletas
    const nowIso = clock.nowIso();
    await container.repositories.instrumentMonthlyReturns.insertMany(USER_ID, [
      createInstrumentMonthlyReturn({
        id: crypto.randomUUID(),
        userId: USER_ID,
        instrumentId: ai.id,
        yearMonth: "2019-01",
        closePrice: "45.5",
        returnBps: 320,
        source: "csv",
        updatedAt: nowIso,
      }),
      createInstrumentMonthlyReturn({
        id: crypto.randomUUID(),
        userId: USER_ID,
        instrumentId: ai.id,
        yearMonth: "2020-01",
        closePrice: "55.0",
        returnBps: 110,
        source: "yahoo_finance",
        updatedAt: nowIso,
      }),
    ]);
    await container.repositories.watchlistMonthlyReturns.deleteByInstrumentAndYearMonths(
      USER_ID,
      wl.id,
      ["2021-01"],
    );
    await container.repositories.watchlistMonthlyReturns.insertMany(USER_ID, [
      createWatchlistMonthlyReturn({
        id: crypto.randomUUID(),
        userId: USER_ID,
        instrumentId: wl.id,
        yearMonth: "2021-01",
        closePrice: "70.0",
        returnBps: 999,
        source: "manual",
        updatedAt: nowIso,
      }),
      createWatchlistMonthlyReturn({
        id: crypto.randomUUID(),
        userId: USER_ID,
        instrumentId: wl.id,
        yearMonth: "2020-02",
        closePrice: "50.0",
        returnBps: -200,
        source: "yahoo_finance",
        updatedAt: nowIso,
      }),
    ]);

    // Refresco forzado (Política 1.A) con nuevos pesos Yahoo (MSFT=500)
    const baseIwdaSummary = await provider.fetchInstrumentSummary({
      symbol: "IWDA.AS",
    });
    const updatedProvider = new FakeMarketDataProvider({
      summaryBySymbol: {
        "IWDA.AS": {
          ...baseIwdaSummary,
          xray: {
            ...baseIwdaSummary.xray,
            topHoldings: [
              { symbol: "AAPL", name: "Apple Inc.", weightBps: 510 },
              { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 500 },
              { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 470 },
            ],
          },
        },
      },
    });
    const refreshUseCase = new SyncMarketFundSheetUseCase({
      unitOfWork: {
        run: (work) =>
          container.db.transaction((tx) =>
            work(createTransactionalRepositories(tx)),
          ),
      },
      marketFundSheets: container.repositories.marketFundSheets,
      marketDataProvider: updatedProvider,
      clock,
    });

    const refreshed = await refreshUseCase.execute(USER_ID, {
      yahooTicker: "IWDA.AS",
      forceRefresh: true,
    });
    expect(refreshed.reusedCache).toBe(false);

    // 1. X-Ray conserva 2 manuales + override MSFT (yahooWeightBps=500) + sectores manuales
    const xrayAfter =
      await container.repositories.instrumentXraySnapshots.findByVehicleId(
        USER_ID,
        vehicle.id,
      );
    expect(xrayAfter?.sectorWeightsSource).toBe("manual");
    expect(xrayAfter?.sectorWeights).toEqual([
      { sector: "technology", weightBps: 3000 },
    ]);
    expect(
      xrayAfter?.topHoldings.find((h) => h.symbol === "MSFT"),
    ).toMatchObject({
      weightBps: 520,
      source: "manual_override",
      yahooWeightBps: 500,
    });
    expect(
      xrayAfter?.topHoldings.filter((h) => h.source === "manual"),
    ).toHaveLength(2);

    // 2. Históricos Análisis y Watchlist borran yahoo_finance obsoletos y conservan CSV/manual
    const aiRowsAfter =
      await container.repositories.instrumentMonthlyReturns.findByInstrument(
        USER_ID,
        ai.id,
      );
    expect(aiRowsAfter.find((r) => r.yearMonth === "2020-01")).toBeUndefined();
    expect(aiRowsAfter.find((r) => r.yearMonth === "2019-01")).toMatchObject({
      source: "csv",
      returnBps: 320,
    });

    const wlRowsAfter =
      await container.repositories.watchlistMonthlyReturns.findByInstrument(
        USER_ID,
        wl.id,
      );
    expect(wlRowsAfter.find((r) => r.yearMonth === "2020-02")).toBeUndefined();
    expect(wlRowsAfter.find((r) => r.yearMonth === "2021-01")).toMatchObject({
      source: "manual",
      returnBps: 999,
    });

    // 3. Aislamiento patrimonial absoluto: vehicles, valuations y transactions intactos
    const vehicleAfter = await container.repositories.vehicles.findById(
      USER_ID,
      vehicle.id,
    );
    expect(vehicleAfter?.initialValueCents).toBe(500_000);
    expect(vehicleAfter?.infoUnits).toBe("60.0000");
    expect(vehicleAfter?.updatedAt).toBe(vehicleBeforeSync?.updatedAt);
    const valuationsAfter =
      await container.repositories.valuations.findByVehicle(
        USER_ID,
        vehicle.id,
      );
    expect(valuationsAfter).toHaveLength(1);
    expect(valuationsAfter[0]?.totalValueCents).toBe(685_000);
    expect(
      await container.repositories.transactions.findByVehicle(
        USER_ID,
        vehicle.id,
      ),
    ).toHaveLength(1);
  });

  it("preserva el 100% de datos previos si Yahoo falla (429/502) y guarda syncStatus='error' sanitizado", async () => {
    const first = await postSync(app, { yahooTicker: "VWCE.DE" });
    expect(first.status).toBe(200);
    const beforeSheet = SyncMarketFundSheetResponseSchema.parse(
      await first.json(),
    ).sheet;

    const failingProvider = new FakeMarketDataProvider({
      errorsBySymbol: {
        "VWCE.DE": new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Yahoo Finance ha limitado temporalmente las consultas.",
          429,
          { symbol: "VWCE.DE" },
        ),
      },
    });
    const failingUc = new SyncMarketFundSheetUseCase({
      unitOfWork: {
        run: (work) =>
          container.db.transaction((tx) =>
            work(createTransactionalRepositories(tx)),
          ),
      },
      marketFundSheets: container.repositories.marketFundSheets,
      marketDataProvider: failingProvider,
      clock,
    });

    await expect(
      failingUc.execute(USER_ID, {
        yahooTicker: "VWCE.DE",
        forceRefresh: true,
      }),
    ).rejects.toThrow(/limitado temporalmente/i);

    const afterRes = await getSheet(app, "VWCE.DE");
    expect(afterRes.status).toBe(200);
    const afterBody = GetMarketFundSheetResponseSchema.parse(
      await afterRes.json(),
    );
    expect(afterBody.sheet?.syncStatus).toBe("error");
    expect(afterBody.sheet?.syncError).toContain("limitado temporalmente");
    expect(afterBody.sheet?.fetchedAt).toBe(beforeSheet.fetchedAt);
    expect(afterBody.sheet?.terBps).toBe(22);
    expect(afterBody.monthlyQuotes).toHaveLength(72);
  });

  it("soporta Renta Fija (bondMetrics), UCITS parcial y tolerancia cuando solo responde 1 de las 2 fuentes Yahoo", async () => {
    const bondRes = await postSync(app, { yahooTicker: "0P0000BONO.F" });
    expect(bondRes.status).toBe(200);
    const bondBody = SyncMarketFundSheetResponseSchema.parse(
      await bondRes.json(),
    );
    expect(bondBody.sheet.equityMetrics).toBeNull();
    expect(bondBody.sheet.morningstarOverallRating).toBeNull();
    expect(bondBody.sheet.bondMetrics?.ratings.aaaBps).toBe(4500);
    expect(bondBody.sheet.bondMetrics?.creditQuality).toBe("AA");

    const ucitsRes = await postSync(app, { yahooTicker: "0P00000RQC.F" });
    expect(ucitsRes.status).toBe(200);
    const ucitsBody = SyncMarketFundSheetResponseSchema.parse(
      await ucitsRes.json(),
    );
    expect(ucitsBody.sheet.equityMetrics).toBeNull();
    expect(ucitsBody.sheet.bondMetrics).toBeNull();
    expect(ucitsBody.sheet.riskStats).toEqual([]);

    // Fallo parcial: summary falla (502) pero history responde -> 200 ready + warnings[]
    const partialProvider = new FakeMarketDataProvider({
      summaryErrorsBySymbol: {
        "VWCE.DE": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "quoteSummary no disponible",
          502,
          { symbol: "VWCE.DE" },
        ),
      },
    });
    const partialSetup = await createTestAppWithProvider(partialProvider);
    try {
      const partialRes = await postSync(partialSetup.app, {
        yahooTicker: "VWCE.DE",
      });
      expect(partialRes.status).toBe(200);
      const partialBody = SyncMarketFundSheetResponseSchema.parse(
        await partialRes.json(),
      );
      expect(partialBody.sheet.syncStatus).toBe("ready");
      expect(partialBody.monthlyQuotesCount).toBe(72);
      expect(partialBody.warnings.length).toBeGreaterThan(0);
    } finally {
      await partialSetup.container.close();
    }
  });

  it("aplica seguridad OWASP: 401 sin sesión, 403 CSRF, 400 ticker inválido y 429 rate-limit market_data", async () => {
    // 401 sin sesión
    expect(
      (await app.request("/api/market-data/fund-sheet/VWCE.DE")).status,
    ).toBe(401);
    expect(
      (
        await app.request("/api/market-data/yahoo/fund-sheet/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Cierre-Client": "web",
          },
          body: JSON.stringify({ yahooTicker: "VWCE.DE" }),
        })
      ).status,
    ).toBe(401);

    // 403 CSRF sin cabecera X-Cierre-Client y con Origin externo
    expect(
      (
        await app.request("/api/market-data/yahoo/fund-sheet/sync", {
          method: "POST",
          headers: {
            Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
            Host: "127.0.0.1:3456",
            Origin: "http://127.0.0.1:3456",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ yahooTicker: "VWCE.DE" }),
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await app.request("/api/market-data/yahoo/fund-sheet/sync", {
          method: "POST",
          headers: authHeaders({
            "Content-Type": "application/json",
            Origin: "https://evil.example",
          }),
          body: JSON.stringify({ yahooTicker: "VWCE.DE" }),
        })
      ).status,
    ).toBe(403);

    // 400 ticker inválido en GET y POST
    const badGet = await getSheet(app, "INVALID%20TICKER!");
    expect(badGet.status).toBe(400);
    ApiErrorSchema.parse(await badGet.json());

    const badPost = await postSync(app, { yahooTicker: "DROP TABLE;" });
    expect(badPost.status).toBe(400);
    ApiErrorSchema.parse(await badPost.json());

    // 429 rate-limit market_data
    const limitedSetup = await createTestAppWithProvider(
      new FakeMarketDataProvider(),
      1,
    );
    try {
      expect(
        (await postSync(limitedSetup.app, { yahooTicker: "VWCE.DE" })).status,
      ).toBe(200);
      expect(
        (await postSync(limitedSetup.app, { yahooTicker: "VWCE.DE" })).status,
      ).toBe(429);
    } finally {
      await limitedSetup.container.close();
    }
  });
});
