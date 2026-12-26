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
import { SearchYahooSymbolsResponseSchema } from "@/shared/contracts/market-data.contract";

describe("Ruta HTTP GET /api/market-data/yahoo/search (Spec 18 — S44)", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;

  beforeEach(async () => {
    const clock = new FakeClock("2026-06-20T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      searchErrorsByQuery: {
        RATELIM_SEARCH: new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Yahoo Finance ha limitado temporalmente las consultas. Espera unos minutos antes de reintentar.",
          429,
        ),
        UNAVAIL_SEARCH: new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "No se ha podido realizar la búsqueda en Yahoo Finance en este momento.",
          502,
        ),
        TIMEOUT_SEARCH: new ExternalMarketDataError(
          "MARKET_DATA_TIMEOUT",
          "Yahoo Finance no respondió a tiempo. Inténtalo de nuevo en unos segundos.",
          504,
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

  it("devuelve 200 priorizando VWCE.DE (EUR) por encima de VWRA.L (USD) al buscar por ISIN IE00BK5BQT80", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    const res = await app.request(
      "/api/market-data/yahoo/search?q=IE00BK5BQT80",
      {
        method: "GET",
        headers: authHeaders(),
      },
    );

    expect(res.status).toBe(200);
    const body = SearchYahooSymbolsResponseSchema.parse(await res.json());

    expect(body.query).toBe("IE00BK5BQT80");
    expect(body.currencyEnriched).toBe(true);
    expect(body.candidates[0]?.symbol).toBe("VWCE.DE");
    expect(body.candidates[0]?.currency).toBe("EUR");
    expect(body.candidates[0]?.isEur).toBe(true);
    expect(body.candidates[0]?.isEuropeanExchange).toBe(true);

    const vwraIndex = body.candidates.findIndex((c) => c.symbol === "VWRA.L");
    const vwceIndex = body.candidates.findIndex((c) => c.symbol === "VWCE.DE");
    expect(vwraIndex).toBeGreaterThan(vwceIndex);
  });

  it("permite búsqueda por nombre con espacios (S&P 500) y devuelve lista vacía si no hay coincidencias", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    const spRes = await app.request(
      `/api/market-data/yahoo/search?q=${encodeURIComponent("S&P 500")}`,
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
    expect(spRes.status).toBe(200);
    const spBody = SearchYahooSymbolsResponseSchema.parse(await spRes.json());
    expect(spBody.candidates[0]?.symbol).toBe("VUAA.DE");
    expect(spBody.candidates[0]?.isEur).toBe(true);
    expect(spBody.candidates.map((c) => c.symbol)).toEqual(
      expect.arrayContaining(["VUAA.DE", "SPY", "^GSPC"]),
    );

    const emptyRes = await app.request(
      "/api/market-data/yahoo/search?q=SINCOINCIDENCIAS999",
      {
        method: "GET",
        headers: authHeaders(),
      },
    );
    expect(emptyRes.status).toBe(200);
    const emptyBody = SearchYahooSymbolsResponseSchema.parse(
      await emptyRes.json(),
    );
    expect(emptyBody.candidates).toEqual([]);
  });

  it("impone seguridad OWASP: 401 sin cookie, 403 con Host malicioso y 400 ante consultas maliciosas o vacías", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    // 401 sin cookie cierre_session
    const unauthRes = await app.request(
      "/api/market-data/yahoo/search?q=IE00BK5BQT80",
      {
        method: "GET",
        headers: { Host: "127.0.0.1:3456" },
      },
    );
    expect(unauthRes.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthRes.json()).code).toBe(
      "UNAUTHORIZED",
    );

    // 403 con Host inválido (DNS Rebinding)
    const badHostRes = await app.request(
      "/api/market-data/yahoo/search?q=IE00BK5BQT80",
      {
        method: "GET",
        headers: authHeaders({ Host: "evil.attacker.com:3456" }),
      },
    );
    expect(badHostRes.status).toBe(403);
    expect(ApiErrorSchema.parse(await badHostRes.json()).code).toBe("FORBIDDEN");

    // 400 sin parámetro q, < 2 caracteres, URL o caracteres prohibidos
    const invalidQueries = [
      "",
      "A",
      "https://evil.com/search",
      "http://127.0.0.1:8080",
      "VWCE?foo=bar",
      "VWCE<script>",
      "user@vwce",
      "VWCE\u0000DE",
    ];

    for (const badQuery of invalidQueries) {
      const res = await app.request(
        `/api/market-data/yahoo/search?q=${encodeURIComponent(badQuery)}`,
        {
          method: "GET",
          headers: authHeaders(),
        },
      );
      expect(res.status, `Query inesperadamente aceptada: ${badQuery}`).toBe(
        400,
      );
      expect(ApiErrorSchema.parse(await res.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    expect(provider.searchCalls).toHaveLength(0);
  });

  it("mapea 429, 502 y 504 de ExternalMarketDataError cumpliendo ApiErrorSchema sin exponer err.stack", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    const errorCases = [
      {
        query: "RATELIM_SEARCH",
        status: 429,
        code: "MARKET_DATA_RATE_LIMITED",
      },
      {
        query: "UNAVAIL_SEARCH",
        status: 502,
        code: "MARKET_DATA_UNAVAILABLE",
      },
      {
        query: "TIMEOUT_SEARCH",
        status: 504,
        code: "MARKET_DATA_TIMEOUT",
      },
    ] as const;

    for (const errCase of errorCases) {
      const res = await app.request(
        `/api/market-data/yahoo/search?q=${encodeURIComponent(errCase.query)}`,
        {
          method: "GET",
          headers: authHeaders(),
        },
      );
      expect(res.status).toBe(errCase.status);
      const rawText = await res.text();
      expect(rawText).not.toContain("stack");
      const parsed = ApiErrorSchema.parse(JSON.parse(rawText));
      expect(parsed.code).toBe(errCase.code);
    }
  });
});
