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
  ApplyYahooMonthlyBatchResponseSchema,
  ApplyYahooRangeResponseSchema,
  PreviewYahooMonthlyBatchResponseSchema,
  PreviewYahooRangeResponseSchema,
} from "@/shared/contracts/market-data.contract";

const LOCAL_USER_ID = "local-user";

describe("Rutas HTTP /api/market-data (Spec 17 — S42)", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-20T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      errorsBySymbol: {
        "NOTFOUND.XX": new ExternalMarketDataError(
          "MARKET_DATA_NOT_FOUND",
          "No se ha encontrado el ticker indicado en Yahoo Finance.",
          404,
          { symbol: "NOTFOUND.XX" },
        ),
        "RATELIM.XX": new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Yahoo Finance ha limitado temporalmente las consultas. Espera unos minutos antes de reintentar.",
          429,
          { symbol: "RATELIM.XX" },
        ),
        "UNAVAIL.XX": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "No se ha podido obtener la serie histórica desde Yahoo Finance en este momento.",
          502,
          { symbol: "UNAVAIL.XX" },
        ),
        "TIMEOUT.XX": new ExternalMarketDataError(
          "MARKET_DATA_TIMEOUT",
          "Yahoo Finance no respondió a tiempo. Inténtalo de nuevo en unos segundos.",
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

  async function seedAnalysisAndWatchlist() {
    const vehicle = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: null,
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 200_000,
        startMonth: "2025-01",
      },
    );
    const analysisInstrument =
      await container.useCases.instruments.create.execute(LOCAL_USER_ID, {
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: null,
        type: "etf",
        linkedVehicleId: vehicle.id,
      });
    const watchlistInstrument =
      await container.useCases.watchlist.create.execute(LOCAL_USER_ID, {
        name: "Vanguard FTSE All-World Watchlist",
        isin: "IE00BK5BQT80",
        yahooTicker: null,
        type: "etf",
      });
    return { vehicle, analysisInstrument, watchlistInstrument };
  }

  it("ejecuta el flujo completo Preview -> Apply de rango histórico y lote mensual vía HTTP", async () => {
    const { analysisInstrument, watchlistInstrument } =
      await seedAnalysisAndWatchlist();
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    // 1. POST /api/market-data/yahoo/range/preview
    const rangePreviewRes = await app.request(
      "/api/market-data/yahoo/range/preview",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "analysis",
          instrumentId: analysisInstrument.id,
          yahooTicker: "vwce.de",
          granularity: "monthly",
          fromMonth: "2026-01",
          toMonth: "2026-03",
        }),
      },
    );
    expect(rangePreviewRes.status).toBe(200);
    const rangePreview = PreviewYahooRangeResponseSchema.parse(
      await rangePreviewRes.json(),
    );
    expect(rangePreview.meta.symbol).toBe("VWCE.DE");
    expect(rangePreview.meta.currency).toBe("EUR");
    expect(rangePreview.rows).toHaveLength(3);
    expect(rangePreview.newCount).toBe(3);

    // 2. POST /api/market-data/yahoo/range/apply
    const rangeApplyRes = await app.request(
      "/api/market-data/yahoo/range/apply",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "analysis",
          instrumentId: analysisInstrument.id,
          yahooTicker: "VWCE.DE",
          saveYahooTicker: true,
          granularity: "monthly",
          replaceAll: false,
          entries: rangePreview.rows.map((row) => ({
            yearMonth: row.period,
            closePrice: row.closePrice,
            returnBps: row.returnBps,
          })),
        }),
      },
    );
    expect(rangeApplyRes.status).toBe(200);
    const rangeApply = ApplyYahooRangeResponseSchema.parse(
      await rangeApplyRes.json(),
    );
    expect(rangeApply).toEqual({
      scope: "analysis",
      instrumentId: analysisInstrument.id,
      granularity: "monthly",
      importedCount: 3,
      overwrittenCount: 0,
      tickerSaved: true,
    });

    // 3. POST /api/market-data/yahoo/monthly-batch/preview (deduplicado por ticker)
    const callsBeforeBatch = provider.calls.length;
    const batchPreviewRes = await app.request(
      "/api/market-data/yahoo/monthly-batch/preview",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          yearMonth: "2026-05",
          items: [
            {
              scope: "analysis",
              instrumentId: analysisInstrument.id,
              yahooTicker: "VWCE.DE",
            },
            {
              scope: "watchlist",
              instrumentId: watchlistInstrument.id,
              yahooTicker: "VWCE.DE",
            },
          ],
        }),
      },
    );
    expect(batchPreviewRes.status).toBe(200);
    const batchPreview = PreviewYahooMonthlyBatchResponseSchema.parse(
      await batchPreviewRes.json(),
    );
    expect(provider.calls.length - callsBeforeBatch).toBe(1);
    expect(batchPreview.newCount).toBe(2);
    expect(batchPreview.rows).toHaveLength(2);

    // 4. POST /api/market-data/yahoo/monthly-batch/apply
    const batchApplyRes = await app.request(
      "/api/market-data/yahoo/monthly-batch/apply",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          yearMonth: "2026-05",
          saveYahooTickers: true,
          items: batchPreview.rows.map((row) => ({
            scope: row.scope,
            instrumentId: row.instrumentId,
            yahooTicker: row.yahooTicker,
            closePrice: row.closePrice,
            returnBps: row.returnBps,
          })),
        }),
      },
    );
    expect(batchApplyRes.status).toBe(200);
    const batchApply = ApplyYahooMonthlyBatchResponseSchema.parse(
      await batchApplyRes.json(),
    );
    expect(batchApply).toEqual({
      yearMonth: "2026-05",
      analysisImportedCount: 1,
      watchlistImportedCount: 1,
      overwrittenCount: 0,
      tickersSavedCount: 1,
    });
  });

  it("impone seguridad OWASP (401 sin cookie, 403 CSRF/Host, 400 anti-SSRF) y mapea 404/429/502/504 con ApiErrorSchema", async () => {
    const { analysisInstrument } = await seedAnalysisAndWatchlist();
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });

    // 401 sin cookie cierre_session
    const unauthRes = await app.request(
      "/api/market-data/yahoo/range/preview",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cierre-Client": "web",
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify({}),
      },
    );
    expect(unauthRes.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthRes.json()).code).toBe(
      "UNAUTHORIZED",
    );

    // 403 sin X-Cierre-Client: web
    const noCsrfRes = await app.request(
      "/api/market-data/yahoo/range/preview",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          Host: "127.0.0.1:3456",
        },
        body: JSON.stringify({}),
      },
    );
    expect(noCsrfRes.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfRes.json()).code).toBe("FORBIDDEN");

    // 403 con Host inválido (DNS Rebinding)
    const badHostRes = await app.request(
      "/api/market-data/yahoo/range/preview",
      {
        method: "POST",
        headers: authHeaders({
          "Content-Type": "application/json",
          Host: "evil.attacker.com:3456",
        }),
        body: JSON.stringify({}),
      },
    );
    expect(badHostRes.status).toBe(403);

    // 400 anti-SSRF para tickers maliciosos
    for (const badTicker of [
      "../etc/passwd",
      "https://evil.com/x",
      "VWCE.DE?q=1",
      "VWCE@DE",
      "VWCE DE",
    ]) {
      const ssrfRes = await app.request(
        "/api/market-data/yahoo/range/preview",
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            scope: "analysis",
            instrumentId: analysisInstrument.id,
            yahooTicker: badTicker,
            granularity: "monthly",
            fromMonth: "2026-01",
            toMonth: "2026-02",
          }),
        },
      );
      expect(ssrfRes.status).toBe(400);
      expect(ApiErrorSchema.parse(await ssrfRes.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // 404, 429, 502, 504 de ExternalMarketDataError sin fuga de stack
    const errorCases = [
      { ticker: "NOTFOUND.XX", status: 404, code: "MARKET_DATA_NOT_FOUND" },
      { ticker: "RATELIM.XX", status: 429, code: "MARKET_DATA_RATE_LIMITED" },
      { ticker: "UNAVAIL.XX", status: 502, code: "MARKET_DATA_UNAVAILABLE" },
      { ticker: "TIMEOUT.XX", status: 504, code: "MARKET_DATA_TIMEOUT" },
    ] as const;

    for (const errCase of errorCases) {
      const res = await app.request("/api/market-data/yahoo/range/preview", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          scope: "analysis",
          instrumentId: analysisInstrument.id,
          yahooTicker: errCase.ticker,
          granularity: "monthly",
          fromMonth: "2026-01",
          toMonth: "2026-02",
        }),
      });
      expect(res.status).toBe(errCase.status);
      const rawText = await res.text();
      expect(rawText).not.toContain("stack");
      const parsed = ApiErrorSchema.parse(JSON.parse(rawText));
      expect(parsed.code).toBe(errCase.code);
    }
  });

  it("inyecta FakeMarketDataProvider automáticamente en createContainer cuando CIERRE_FAKE_MARKET_DATA=true", async () => {
    const previousFlag = process.env.CIERRE_FAKE_MARKET_DATA;
    process.env.CIERRE_FAKE_MARKET_DATA = "true";
    const envContainer = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });

    try {
      const wl = await envContainer.useCases.watchlist.create.execute(
        LOCAL_USER_ID,
        {
          name: "ETF Fake Env",
          type: "etf",
        },
      );
      const preview =
        await envContainer.useCases.marketData.previewYahooRange.execute(
          LOCAL_USER_ID,
          {
            scope: "watchlist",
            instrumentId: wl.id,
            yahooTicker: "VWCE.DE",
            granularity: "monthly",
            fromMonth: "2026-01",
            toMonth: "2026-02",
          },
        );
      expect(preview.meta.symbol).toBe("VWCE.DE");
      expect(preview.rows).toHaveLength(2);
    } finally {
      await envContainer.close();
      if (previousFlag === undefined) {
        delete process.env.CIERRE_FAKE_MARKET_DATA;
      } else {
        process.env.CIERRE_FAKE_MARKET_DATA = previousFlag;
      }
    }
  });
});
