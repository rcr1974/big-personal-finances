import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  GetMonthlyCloseDraftResponseSchema,
  SuggestMonthlyCloseValuationsResponseSchema,
} from "@/shared/contracts/monthly-close.contract";
import { PreviewWatchlistYahooProfileResponseSchema } from "@/shared/contracts/profile-enrichment.contract";

const LOCAL_USER_ID = "local-user";

describe("Rutas HTTP S50: /api/market-data/yahoo/profile/preview y /api/monthly-close/suggest-valuations", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-05T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      rawSeriesBySymbol: {
        "VWCE.DE": {
          meta: {
            symbol: "VWCE.DE",
            shortName: "VWCE Raw",
            exchangeName: "GER",
            currency: "EUR",
          },
          quotes: [{ date: "2026-11-30", closePrice: "136.42" }],
        },
        SPY: {
          meta: {
            symbol: "SPY",
            shortName: "SPY Raw",
            exchangeName: "PCX",
            currency: "USD",
          },
          quotes: [{ date: "2026-11-30", closePrice: "590.00" }],
        },
      },
      summaryErrorsBySymbol: {
        "NOTFOUND.XX": new ExternalMarketDataError(
          "MARKET_DATA_NOT_FOUND",
          "No se ha encontrado el ticker indicado en Yahoo Finance.",
          404,
          { symbol: "NOTFOUND.XX" },
        ),
        "RATELIM.XX": new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Yahoo Finance ha limitado temporalmente las consultas.",
          429,
          { symbol: "RATELIM.XX" },
        ),
        "UNAVAIL.XX": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "No se ha podido consultar Yahoo Finance en este momento.",
          502,
          { symbol: "UNAVAIL.XX" },
        ),
        "TIMEOUT.XX": new ExternalMarketDataError(
          "MARKET_DATA_TIMEOUT",
          "Yahoo Finance no respondió a tiempo.",
          504,
          { symbol: "TIMEOUT.XX" },
        ),
      },
    });
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("ejecuta POST /api/market-data/yahoo/profile/preview, GET /api/monthly-close/draft y POST /api/monthly-close/suggest-valuations sin escribir en BD", async () => {
    const wl = await container.useCases.watchlist.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard FTSE All-World",
        type: "etf",
        yahooTicker: "VWCE.DE",
        assetManager: "Vanguard",
        category: "Categoría Propia",
      },
    );

    const vEur = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "VWCE Cartera",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "VWCE.DE",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 600_000,
        startMonth: "2026-01",
        infoUnits: "45.2000",
      },
    );
    const vUsd = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "SPY USD",
        yahooTicker: "SPY",
        type: "etf",
        institution: "IBKR",
        initialValueCents: 400_000,
        startMonth: "2026-01",
        infoUnits: "10",
      },
    );

    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    // 1. POST /api/market-data/yahoo/profile/preview
    const profileRes = await app.request(
      "/api/market-data/yahoo/profile/preview",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          yahooTicker: "vwce.de",
          instrumentId: wl.id,
        }),
      },
    );
    expect(profileRes.status).toBe(200);
    const profile = PreviewWatchlistYahooProfileResponseSchema.parse(
      await profileRes.json(),
    );
    expect(profile.yahooTicker).toBe("VWCE.DE");
    expect(profile.availableCount).toBe(6);
    expect(
      profile.fields.find((f) => f.key === "category"),
    ).toMatchObject({
      status: "conflict",
      defaultSelected: false,
    });
    expect(
      profile.fields.find((f) => f.key === "terBps"),
    ).toMatchObject({
      status: "new",
      defaultSelected: true,
    });

    // 2. GET /api/monthly-close/draft expone yahooTicker
    const draftRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
    expect(draftRes.status).toBe(200);
    const draft = GetMonthlyCloseDraftResponseSchema.parse(
      await draftRes.json(),
    );
    expect(
      draft.vehicleValuations.find((v) => v.vehicleId === vEur.id)?.yahooTicker,
    ).toBe("VWCE.DE");

    // 3. POST /api/monthly-close/suggest-valuations (estrictamente solo lectura)
    const valuationsBefore =
      await container.repositories.valuations.findAll(LOCAL_USER_ID);
    const vehiclesBefore = await container.repositories.vehicles.findAll(
      LOCAL_USER_ID,
      { includeArchived: true },
    );

    const suggestRes = await app.request(
      "/api/monthly-close/suggest-valuations",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ yearMonth: "2026-11" }),
      },
    );
    expect(suggestRes.status).toBe(200);
    const suggested = SuggestMonthlyCloseValuationsResponseSchema.parse(
      await suggestRes.json(),
    );
    expect(suggested.eligibleCount).toBe(1);
    expect(suggested.excludedCount).toBe(1);
    expect(suggested.suggestions[0]).toMatchObject({
      vehicleId: vEur.id,
      suggestedTotalValueCents: 616_618,
      suggestedUnitPriceCents: 13_642,
      deltaVsPreviousBps: 277,
    });
    expect(suggested.excluded[0]).toMatchObject({
      vehicleId: vUsd.id,
      reason: "non_eur_currency",
      currency: "USD",
    });

    expect(
      await container.repositories.valuations.findAll(LOCAL_USER_ID),
    ).toEqual(valuationsBefore);
    expect(
      await container.repositories.vehicles.findAll(LOCAL_USER_ID, {
        includeArchived: true,
      }),
    ).toEqual(vehiclesBefore);
  });

  it("impone seguridad OWASP (401/403/400) y mapeo seguro de errores sin fuga de stack en ambas rutas POST", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    const endpoints = [
      {
        path: "/api/market-data/yahoo/profile/preview",
        validBody: { yahooTicker: "VWCE.DE" },
      },
      {
        path: "/api/monthly-close/suggest-valuations",
        validBody: { yearMonth: "2026-11" },
      },
    ] as const;

    for (const endpoint of endpoints) {
      // 401 sin cookie cierre_session
      const unauthRes = await app.request(endpoint.path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cierre-Client": "web",
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify(endpoint.validBody),
      });
      expect(unauthRes.status).toBe(401);
      expect(ApiErrorSchema.parse(await unauthRes.json()).code).toBe(
        "UNAUTHORIZED",
      );

      // 403 sin X-Cierre-Client: web
      const noCsrfRes = await app.request(endpoint.path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify(endpoint.validBody),
      });
      expect(noCsrfRes.status).toBe(403);
      expect(ApiErrorSchema.parse(await noCsrfRes.json()).code).toBe(
        "FORBIDDEN",
      );

      // 403 con Host inválido (DNS Rebinding)
      const badHostRes = await app.request(endpoint.path, {
        method: "POST",
        headers: authHeaders({
          "Content-Type": "application/json",
          Host: "evil.attacker.com:3456",
        }),
        body: JSON.stringify(endpoint.validBody),
      });
      expect(badHostRes.status).toBe(403);
    }

    // 400 anti-SSRF en profile/preview
    const ssrfRes = await app.request(
      "/api/market-data/yahoo/profile/preview",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ yahooTicker: "https://evil.com/x" }),
      },
    );
    expect(ssrfRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await ssrfRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // 400 mes futuro e inválido en suggest-valuations
    for (const badMonth of ["2027-01", "2026-13"]) {
      const badMonthRes = await app.request(
        "/api/monthly-close/suggest-valuations",
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ yearMonth: badMonth }),
        },
      );
      expect(badMonthRes.status).toBe(400);
      expect(ApiErrorSchema.parse(await badMonthRes.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // 404/429/502/504 en profile/preview sin err.stack
    const errorCases = [
      { ticker: "NOTFOUND.XX", status: 404, code: "MARKET_DATA_NOT_FOUND" },
      { ticker: "RATELIM.XX", status: 429, code: "MARKET_DATA_RATE_LIMITED" },
      { ticker: "UNAVAIL.XX", status: 502, code: "MARKET_DATA_UNAVAILABLE" },
      { ticker: "TIMEOUT.XX", status: 504, code: "MARKET_DATA_TIMEOUT" },
    ] as const;

    for (const errCase of errorCases) {
      const res = await app.request("/api/market-data/yahoo/profile/preview", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ yahooTicker: errCase.ticker }),
      });
      expect(res.status).toBe(errCase.status);
      const rawText = await res.text();
      expect(rawText).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(rawText)).code).toBe(errCase.code);
    }
  });
});
