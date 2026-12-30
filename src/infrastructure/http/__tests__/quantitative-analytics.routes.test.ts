import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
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
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  AnalysisInstrumentDtoSchema,
  ListAnalysisInstrumentsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  QuantitativeComparisonAnalyticsResponseSchema,
  QuantitativeDetailAnalyticsResponseSchema,
} from "@/shared/contracts/quantitative-analytics.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";
import {
  ListWatchlistInstrumentsResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

const MISSING_UUID = "99999999-9999-4999-8999-999999999999";

function buildMonthlyEntries(
  startYear: number,
  bpsValues: readonly number[],
): Array<{ yearMonth: string; returnBps: number }> {
  return bpsValues.map((returnBps, idx) => {
    const totalMonths = startYear * 12 + idx;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    return {
      yearMonth: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`,
      returnBps,
    };
  });
}

const BENCHMARK_18M_BPS = [
  240, 160, -640, -720, -480, 510, 490, 420, 340, 210, 190, 150, 170, 120, -70,
  230, 180, 150,
];
const FUND_18M_BPS = BENCHMARK_18M_BPS.map((bps, idx) =>
  idx % 2 === 0 ? bps + 10 : bps - 10,
);
const SP500_18M_BPS = BENCHMARK_18M_BPS.map((bps) => Math.round(bps * 1.12));

describe("Rutas HTTP /analytics en Análisis y Watchlist (Spec 18 — S46)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;
  let fetchDailySeriesSpy: ReturnType<typeof vi.fn>;
  let searchSymbolsSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    fetchDailySeriesSpy = vi.fn().mockRejectedValue(new Error("NO_YAHOO_CALL"));
    searchSymbolsSpy = vi.fn().mockRejectedValue(new Error("NO_YAHOO_CALL"));
    const forbiddenProvider: MarketDataProvider = {
      fetchDailySeries:
        fetchDailySeriesSpy as MarketDataProvider["fetchDailySeries"],
      searchSymbols: searchSymbolsSpy as MarketDataProvider["searchSymbols"],
      fetchInstrumentSummary: vi
        .fn()
        .mockRejectedValue(
          new Error("NO_YAHOO_CALL"),
        ) as MarketDataProvider["fetchInstrumentSummary"],
      fetchDividendAndSplitEvents: vi
        .fn()
        .mockRejectedValue(
          new Error("NO_YAHOO_CALL"),
        ) as MarketDataProvider["fetchDividendAndSplitEvents"],
      fetchFullMarketHistory: vi
        .fn()
        .mockRejectedValue(
          new Error("NO_YAHOO_CALL"),
        ) as MarketDataProvider["fetchFullMarketHistory"],
    };

    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: forbiddenProvider,
    });
    app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      container,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("exige sesión válida (401) en los 4 endpoints /analytics", async () => {
    const endpoints = [
      "/api/instruments/analytics",
      `/api/instruments/${MISSING_UUID}/analytics`,
      "/api/watchlist/analytics",
      `/api/watchlist/${MISSING_UUID}/analytics`,
    ];

    for (const url of endpoints) {
      const res = await app.request(url, {
        headers: { Host: "127.0.0.1:3456" },
      });
      expect(res.status).toBe(401);
      expect(ApiErrorSchema.parse(await res.json()).code).toBe("UNAUTHORIZED");
    }
  });

  it("devuelve 400 ante parámetros inválidos y 404 ante :id inexistente", async () => {
    const badRequests = [
      "/api/instruments/analytics?fromYear=2025&toYear=2023",
      "/api/instruments/analytics?riskFreeRateBps=2500",
      "/api/instruments/analytics?benchmarkId=not-a-uuid",
      "/api/instruments/not-a-uuid/analytics",
      "/api/watchlist/analytics?type=Invalid-Type!",
      "/api/watchlist/analytics?portfolioFilter=bad_filter",
      "/api/watchlist/analytics?riskFreeRateBps=-5",
      "/api/watchlist/not-a-uuid/analytics",
    ];

    for (const url of badRequests) {
      const res = await app.request(url, { headers: authHeaders() });
      expect(res.status).toBe(400);
      expect(ApiErrorSchema.parse(await res.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    const notFoundInst = await app.request(
      `/api/instruments/${MISSING_UUID}/analytics`,
      { headers: authHeaders() },
    );
    expect(notFoundInst.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundInst.json()).code).toBe(
      "NOT_FOUND",
    );

    const notFoundWl = await app.request(
      `/api/watchlist/${MISSING_UUID}/analytics`,
      { headers: authHeaders() },
    );
    expect(notFoundWl.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundWl.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("sirve /api/instruments/analytics y /:id/analytics con degradación, benchmarkId, Rf y 0 llamadas a Yahoo", async () => {
    const listRes = await app.request("/api/instruments", {
      headers: authHeaders(),
    });
    const msci = ListAnalysisInstrumentsResponseSchema.parse(
      await listRes.json(),
    ).instruments.find((inst) => inst.isBenchmark)!;

    // Benchmark sin meses todavía -> benchmarkHasMonthlyData=false
    const emptyBenchRes = await app.request("/api/instruments/analytics", {
      headers: authHeaders(),
    });
    expect(emptyBenchRes.status).toBe(200);
    const emptyBench = QuantitativeComparisonAnalyticsResponseSchema.parse(
      await emptyBenchRes.json(),
    );
    expect(emptyBench.benchmarkHasMonthlyData).toBe(false);
    expect(emptyBench.riskFreeRateBps).toBe(200);

    const vehicle = VehicleDtoSchema.parse(
      await (
        await app.request("/api/vehicles", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Vanguard Global Stock",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 100_000,
            startMonth: "2024-01",
          }),
        })
      ).json(),
    );
    const fund = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Vanguard Global",
            type: "fund",
            linkedVehicleId: vehicle.id,
          }),
        })
      ).json(),
    );
    const altIndex = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Índice Alternativo",
            type: "index",
          }),
        })
      ).json(),
    );

    await app.request(`/api/instruments/${msci.id}/monthly-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: buildMonthlyEntries(2024, BENCHMARK_18M_BPS),
      }),
    });
    await app.request(`/api/instruments/${fund.id}/monthly-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: buildMonthlyEntries(2024, FUND_18M_BPS),
      }),
    });

    const compRes = await app.request(
      "/api/instruments/analytics?fromYear=2024&toYear=2025&riskFreeRateBps=300",
      { headers: authHeaders() },
    );
    expect(compRes.status).toBe(200);
    const comp = QuantitativeComparisonAnalyticsResponseSchema.parse(
      await compRes.json(),
    );
    expect(comp.benchmarkHasMonthlyData).toBe(true);
    expect(comp.riskFreeRateBps).toBe(300);
    expect(comp.crisisEpisodes.length).toBeGreaterThanOrEqual(1);

    const altRow = comp.rows.find((row) => row.instrument.id === altIndex.id);
    expect(altRow?.risk.hasSufficientMonthlyData).toBe(false);

    const detailRes = await app.request(
      `/api/instruments/${fund.id}/analytics?benchmarkId=${msci.id}&riskFreeRateBps=100`,
      { headers: authHeaders() },
    );
    expect(detailRes.status).toBe(200);
    const detail = QuantitativeDetailAnalyticsResponseSchema.parse(
      await detailRes.json(),
    );
    expect(detail.instrument.id).toBe(fund.id);
    expect(detail.benchmarkInstrumentId).toBe(msci.id);
    expect(detail.riskFreeRateBps).toBe(100);
    expect(detail.instrumentSeries).toHaveLength(18);
    expect(detail.benchmarkSeries).toHaveLength(18);

    expect(fetchDailySeriesSpy).not.toHaveBeenCalled();
    expect(searchSymbolsSpy).not.toHaveBeenCalled();
  });

  it("sirve /api/watchlist/analytics (con filtros) y /:id/analytics (con prioridad benchmarkInstrumentId) sin llamar a Yahoo", async () => {
    const listRes = await app.request("/api/watchlist", {
      headers: authHeaders(),
    });
    const msci = ListWatchlistInstrumentsResponseSchema.parse(
      await listRes.json(),
    ).instruments.find((inst) => inst.isBenchmark)!;

    const sp500 = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "S&P 500 EUR",
            ticker: "SPXEUR",
            type: "index",
          }),
        })
      ).json(),
    );
    const fidelity = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Fidelity S&P 500",
            isin: "IE00BYX5MX67",
            type: "fund",
            benchmarkInstrumentId: sp500.id,
            tags: ["Estados Unidos"],
          }),
        })
      ).json(),
    );

    await app.request(`/api/watchlist/${msci.id}/monthly-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: buildMonthlyEntries(2024, BENCHMARK_18M_BPS),
      }),
    });
    await app.request(`/api/watchlist/${sp500.id}/monthly-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: buildMonthlyEntries(2024, SP500_18M_BPS),
      }),
    });
    await app.request(`/api/watchlist/${fidelity.id}/monthly-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: buildMonthlyEntries(2024, FUND_18M_BPS),
      }),
    });

    const filteredRes = await app.request(
      "/api/watchlist/analytics?tag=estados%20unidos&portfolioFilter=not_in_portfolio",
      { headers: authHeaders() },
    );
    expect(filteredRes.status).toBe(200);
    const filtered = QuantitativeComparisonAnalyticsResponseSchema.parse(
      await filteredRes.json(),
    );
    expect(filtered.rows.map((r) => r.instrument.id).sort()).toEqual(
      [msci.id, fidelity.id].sort(),
    );

    const detailRes = await app.request(
      `/api/watchlist/${fidelity.id}/analytics`,
      { headers: authHeaders() },
    );
    expect(detailRes.status).toBe(200);
    const detail = QuantitativeDetailAnalyticsResponseSchema.parse(
      await detailRes.json(),
    );
    expect(detail.benchmarkInstrumentId).toBe(sp500.id);
    expect(detail.benchmarkHasMonthlyData).toBe(true);

    expect(fetchDailySeriesSpy).not.toHaveBeenCalled();
    expect(searchSymbolsSpy).not.toHaveBeenCalled();
  });
});
