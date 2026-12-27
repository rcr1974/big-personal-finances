import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { GetInstrumentDividendsResponseSchema } from "@/shared/contracts/dividends.contract";
import {
  GetInstrumentXRayResponseSchema,
  RefreshInstrumentXRayBatchResponseSchema,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";

const LOCAL_USER_ID = "local-user";

describe("Rutas HTTP S51: X-Ray individual, Solapamiento, Dividendos/Splits y Refresco Yahoo", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-20T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      summaryErrorsBySymbol: {
        "ERR502.XX": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "No se ha podido consultar Yahoo Finance en este momento.",
          502,
          { symbol: "ERR502.XX" },
        ),
      },
      eventsErrorsBySymbol: {
        "ERR404.XX": new ExternalMarketDataError(
          "MARKET_DATA_NOT_FOUND",
          "Ticker no encontrado en Yahoo Finance.",
          404,
          { symbol: "ERR404.XX" },
        ),
      },
    });
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
    });
    app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ejecuta el flujo completo de las 9 rutas HTTP, garantiza GET 100% offline, deduplicación en lote y ON DELETE CASCADE", async () => {
    // Crear vehículos en cartera y valoraciones reales
    const vIwda = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "iShares MSCI World",
        isinOrTicker: "IE00B4L5Y983",
        yahooTicker: "IWDA.AS",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 600_000,
        startMonth: "2026-01",
      },
    );
    const vVwce = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "VWCE.DE",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 400_000,
        startMonth: "2026-01",
      },
    );
    const vUcits = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard Global UCITS",
        isinOrTicker: "IE00B03HD191",
        yahooTicker: "0P00000RQC.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 250_000,
        startMonth: "2026-01",
      },
    );

    const aiIwda = await container.useCases.instruments.create.execute(
      LOCAL_USER_ID,
      {
        name: "iShares MSCI World",
        isinOrTicker: "IWDA",
        yahooTicker: "IWDA.AS",
        type: "etf",
        linkedVehicleId: vIwda.id,
      },
    );
    const aiVwce = await container.useCases.instruments.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "VWCE",
        yahooTicker: "VWCE.DE",
        type: "etf",
        linkedVehicleId: vVwce.id,
      },
    );
    const aiUcits = await container.useCases.instruments.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard Global UCITS",
        isinOrTicker: "IE00B03HD191",
        yahooTicker: "0P00000RQC.F",
        type: "fund",
        linkedVehicleId: vUcits.id,
      },
    );

    const wlVusa = await container.useCases.watchlist.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard S&P 500 Dist",
        type: "etf",
        yahooTicker: "VUSA.AS",
      },
    );
    const wlVwce = await container.useCases.watchlist.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard FTSE All-World Watchlist",
        type: "etf",
        yahooTicker: "VWCE.DE",
      },
    );

    // 1. POST /api/market-data/yahoo/xray/refresh (individual en Watchlist)
    const refreshSingleRes = await app.request(
      "/api/market-data/yahoo/xray/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "watchlist",
          instrumentId: wlVusa.id,
          yahooTicker: "VUSA.AS",
          saveYahooTicker: true,
        }),
      },
    );
    expect(refreshSingleRes.status).toBe(200);
    const singleXray = GetInstrumentXRayResponseSchema.parse(
      await refreshSingleRes.json(),
    );
    expect(singleXray.snapshot?.coverageStatus).toBe("full");

    // 2. POST /api/market-data/yahoo/xray/refresh-batch en Análisis (incluye UCITS unavailable)
    const spySummary = vi.spyOn(provider, "fetchInstrumentSummary");
    const batchAnalysisRes = await app.request(
      "/api/market-data/yahoo/xray/refresh-batch",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "analysis",
          items: [
            { instrumentId: aiIwda.id, yahooTicker: "IWDA.AS" },
            { instrumentId: aiVwce.id, yahooTicker: "VWCE.DE" },
            { instrumentId: aiUcits.id, yahooTicker: "0P00000RQC.F" },
          ],
          saveYahooTickers: false,
        }),
      },
    );
    expect(batchAnalysisRes.status).toBe(200);
    const batchAnalysis = RefreshInstrumentXRayBatchResponseSchema.parse(
      await batchAnalysisRes.json(),
    );
    expect(batchAnalysis.refreshedCount).toBe(2);
    expect(batchAnalysis.unavailableCount).toBe(1);
    expect(batchAnalysis.errorCount).toBe(0);
    expect(spySummary).toHaveBeenCalledTimes(3);

    // También refrescamos VWCE en Watchlist para tener 2 con X-Ray
    await app.request("/api/market-data/yahoo/xray/refresh", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        scope: "watchlist",
        instrumentId: wlVwce.id,
        yahooTicker: "VWCE.DE",
      }),
    });

    // 3. POST /api/market-data/yahoo/dividends/refresh en Análisis y Watchlist
    const refreshDivAiRes = await app.request(
      "/api/market-data/yahoo/dividends/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "analysis",
          instrumentId: aiIwda.id,
          yahooTicker: "VUSA.AS",
          saveYahooTicker: false,
        }),
      },
    );
    expect(refreshDivAiRes.status).toBe(200);
    const divAi = GetInstrumentDividendsResponseSchema.parse(
      await refreshDivAiRes.json(),
    );
    expect(divAi.hasSnapshot).toBe(true);
    expect(divAi.summary.lastFullYear?.year).toBe(2025);
    expect(divAi.splits).toHaveLength(1);

    const refreshDivWlRes = await app.request(
      "/api/market-data/yahoo/dividends/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "watchlist",
          instrumentId: wlVusa.id,
          yahooTicker: "SPY",
          saveYahooTicker: false,
        }),
      },
    );
    expect(refreshDivWlRes.status).toBe(200);
    const divWl = GetInstrumentDividendsResponseSchema.parse(
      await refreshDivWlRes.json(),
    );
    expect(divWl.currency).toBe("USD");
    expect(divWl.isNonEurCurrency).toBe(true);

    // 4. Todas las rutas GET son 100% offline (0 llamadas al provider)
    const spySummaryOffline = vi.spyOn(provider, "fetchInstrumentSummary");
    const spyEventsOffline = vi.spyOn(provider, "fetchDividendAndSplitEvents");
    spySummaryOffline.mockClear();
    spyEventsOffline.mockClear();

    const getAiXray = await app.request(`/api/instruments/${aiIwda.id}/xray`, {
      headers: authHeaders(),
    });
    expect(getAiXray.status).toBe(200);
    expect(
      GetInstrumentXRayResponseSchema.parse(await getAiXray.json()).snapshot
        ?.coverageStatus,
    ).toBe("full");

    const getWlXray = await app.request(`/api/watchlist/${wlVusa.id}/xray`, {
      headers: authHeaders(),
    });
    expect(getWlXray.status).toBe(200);
    expect(
      GetInstrumentXRayResponseSchema.parse(await getWlXray.json()).snapshot
        ?.coverageStatus,
    ).toBe("full");

    const getAiOverlap = await app.request(
      "/api/instruments/xray-overlap?mode=portfolio_weighted",
      { headers: authHeaders() },
    );
    expect(getAiOverlap.status).toBe(200);
    const aiOverlap = XRayOverlapResponseSchema.parse(
      await getAiOverlap.json(),
    );
    expect(aiOverlap.mode).toBe("portfolio_weighted");
    expect(aiOverlap.coverageBps).toBe(8000); // 1_000_000 / 1_250_000
    expect(aiOverlap.excludedInstruments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          instrumentId: aiUcits.id,
          reason: "no_xray_data",
        }),
      ]),
    );
    expect(aiOverlap.pairOverlaps[0]?.level).toBe("high");

    const getWlOverlap = await app.request(
      `/api/watchlist/xray-overlap?instrumentIds=${wlVusa.id},${wlVwce.id}`,
      { headers: authHeaders() },
    );
    expect(getWlOverlap.status).toBe(200);
    const wlOverlap = XRayOverlapResponseSchema.parse(
      await getWlOverlap.json(),
    );
    expect(wlOverlap.mode).toBe("equal");
    expect(wlOverlap.coveredInstruments).toHaveLength(2);
    expect(wlOverlap.overlappingCompaniesCount).toBeGreaterThanOrEqual(5);

    const getAiDivs = await app.request(
      `/api/instruments/${aiIwda.id}/dividends`,
      { headers: authHeaders() },
    );
    expect(getAiDivs.status).toBe(200);
    expect(
      GetInstrumentDividendsResponseSchema.parse(await getAiDivs.json())
        .hasSnapshot,
    ).toBe(true);

    const getWlDivs = await app.request(
      `/api/watchlist/${wlVusa.id}/dividends`,
      { headers: authHeaders() },
    );
    expect(getWlDivs.status).toBe(200);
    expect(
      GetInstrumentDividendsResponseSchema.parse(await getWlDivs.json())
        .currency,
    ).toBe("USD");

    expect(spySummaryOffline).not.toHaveBeenCalled();
    expect(spyEventsOffline).not.toHaveBeenCalled();

    // 5. ON DELETE CASCADE al eliminar un instrumento con snapshots asociados
    const deleteRes = await app.request(`/api/instruments/${aiIwda.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteRes.status).toBe(204);
    expect(
      await container.repositories.instrumentXraySnapshots.findByScopeAndInstrumentId(
        LOCAL_USER_ID,
        "analysis",
        aiIwda.id,
      ),
    ).toBeNull();
    expect(
      await container.repositories.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        LOCAL_USER_ID,
        "analysis",
        aiIwda.id,
      ),
    ).toBeNull();
  });

  it("impone seguridad OWASP (401/403/400) y traduce errores del proveedor sin fugas de err.stack", async () => {
    const wl = await container.useCases.watchlist.create.execute(
      LOCAL_USER_ID,
      {
        name: "Test OWASP",
        type: "etf",
        yahooTicker: "VWCE.DE",
      },
    );

    const getPaths = [
      `/api/instruments/${wl.id}/xray`,
      `/api/watchlist/${wl.id}/xray`,
      "/api/instruments/xray-overlap",
      "/api/watchlist/xray-overlap",
      `/api/instruments/${wl.id}/dividends`,
      `/api/watchlist/${wl.id}/dividends`,
    ];

    for (const path of getPaths) {
      const unauth = await app.request(path, {
        method: "GET",
        headers: { Host: "127.0.0.1:3456" },
      });
      expect(unauth.status).toBe(401);
      expect(ApiErrorSchema.parse(await unauth.json()).code).toBe(
        "UNAUTHORIZED",
      );
    }

    const postEndpoints = [
      {
        path: "/api/market-data/yahoo/xray/refresh",
        body: {
          scope: "watchlist",
          instrumentId: wl.id,
          yahooTicker: "VWCE.DE",
        },
      },
      {
        path: "/api/market-data/yahoo/xray/refresh-batch",
        body: {
          scope: "watchlist",
          items: [{ instrumentId: wl.id, yahooTicker: "VWCE.DE" }],
        },
      },
      {
        path: "/api/market-data/yahoo/dividends/refresh",
        body: {
          scope: "watchlist",
          instrumentId: wl.id,
          yahooTicker: "VUSA.AS",
        },
      },
    ];

    for (const ep of postEndpoints) {
      // 401 sin cookie
      const noCookie = await app.request(ep.path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cierre-Client": "web",
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify(ep.body),
      });
      expect(noCookie.status).toBe(401);

      // 403 sin X-Cierre-Client: web
      const noCsrf = await app.request(ep.path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify(ep.body),
      });
      expect(noCsrf.status).toBe(403);
      expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");

      // 403 Host inválido
      const badHost = await app.request(ep.path, {
        method: "POST",
        headers: authHeaders({
          "Content-Type": "application/json",
          Host: "evil.example.com:3456",
        }),
        body: JSON.stringify(ep.body),
      });
      expect(badHost.status).toBe(403);
    }

    // 400 ticker malicioso (anti-SSRF)
    const badTickerRes = await app.request(
      "/api/market-data/yahoo/xray/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "watchlist",
          instrumentId: wl.id,
          yahooTicker: "https://attacker.com/x",
        }),
      },
    );
    expect(badTickerRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badTickerRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // 400 modo portfolio_weighted en watchlist
    const badModeRes = await app.request(
      "/api/watchlist/xray-overlap?mode=portfolio_weighted",
      { headers: authHeaders() },
    );
    expect(badModeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badModeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // 502/404 sin err.stack en refresh X-Ray y dividendos
    const errXrayRes = await app.request(
      "/api/market-data/yahoo/xray/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "watchlist",
          instrumentId: wl.id,
          yahooTicker: "ERR502.XX",
        }),
      },
    );
    expect(errXrayRes.status).toBe(502);
    const errXrayText = await errXrayRes.text();
    expect(errXrayText).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(errXrayText)).code).toBe(
      "MARKET_DATA_UNAVAILABLE",
    );

    const errDivRes = await app.request(
      "/api/market-data/yahoo/dividends/refresh",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "watchlist",
          instrumentId: wl.id,
          yahooTicker: "ERR404.XX",
        }),
      },
    );
    expect(errDivRes.status).toBe(404);
    const errDivText = await errDivRes.text();
    expect(errDivText).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(errDivText)).code).toBe(
      "MARKET_DATA_NOT_FOUND",
    );
  });
});
