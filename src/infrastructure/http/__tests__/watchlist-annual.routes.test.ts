import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  ListWatchlistInstrumentsResponseSchema,
  WatchlistComparisonResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Rutas HTTP /api/watchlist Rentabilidades Anuales y Aislamiento (S32)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      container,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("soporta rentabilidades anuales (PUT /:id/annual-returns, PUT /annual-returns/by-year, DELETE /:id/annual-returns/:year) y comparador filtrado (GET /comparison)", async () => {
    // 1. Sembrar MSCI World y crear vehículo + 2 instrumentos Watchlist
    const initList = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: authHeaders() })
      ).json(),
    );
    const msci = initList.instruments[0];
    expect(msci).toBeDefined();

    await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Cartera",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      }),
    });

    const vanguard = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Vanguard Global Stock",
            isin: "IE00B03HD191",
            type: "fund",
            terBps: 18,
            tags: ["Global", "Indexado"],
          }),
        })
      ).json(),
    );

    const etfEuropa = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "iShares Core MSCI Europe",
            isin: "IE00B4K48X80",
            type: "etf",
            terBps: 12,
            tags: ["Europa", "Indexado"],
          }),
        })
      ).json(),
    );

    // 2. PUT /api/watchlist/:id/annual-returns (alta + actualización + deletions)
    const upsertRes = await app.request(
      `/api/watchlist/${vanguard.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [
            { year: 2023, returnBps: 1948 },
            { year: 2024, returnBps: 2641 },
            { year: 2025, returnBps: 662 },
          ],
          deletions: [],
        }),
      },
    );
    expect(upsertRes.status).toBe(200);
    expect(UpsertAnnualReturnsResponseSchema.parse(await upsertRes.json())).toEqual({
      instrumentId: vanguard.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    // Solapamiento entries/deletions -> 400 sin stack trace
    const overlapRes = await app.request(
      `/api/watchlist/${vanguard.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [{ year: 2024, returnBps: 1000 }],
          deletions: [2024],
        }),
      },
    );
    expect(overlapRes.status).toBe(400);
    const overlapRaw = await overlapRes.text();
    expect(overlapRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(overlapRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    // 3. PUT /api/watchlist/annual-returns/by-year (carga batch atómica)
    const batchRes = await app.request(
      "/api/watchlist/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2025,
          entries: [
            { instrumentId: vanguard.id, returnBps: 670 },
            { instrumentId: etfEuropa.id, returnBps: 910 },
          ],
        }),
      },
    );
    expect(batchRes.status).toBe(200);
    expect(
      UpsertAnnualReturnsByYearResponseSchema.parse(await batchRes.json()),
    ).toEqual({ year: 2025, upsertedCount: 2 });

    // Batch con un instrumentId inexistente -> 404 y 0 escrituras parciales
    const badBatchRes = await app.request(
      "/api/watchlist/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: vanguard.id, returnBps: 500 },
            {
              instrumentId: "99999999-9999-4999-8999-999999999999",
              returnBps: 500,
            },
          ],
        }),
      },
    );
    expect(badBatchRes.status).toBe(404);
    expect(
      await container.repositories.watchlistAnnualReturns.findByInstrumentAndYear(
        "local-user",
        vanguard.id,
        2026,
      ),
    ).toBeNull();

    // 4. DELETE /api/watchlist/:id/annual-returns/:year -> 204, 400 año inválido, 404 inexistente
    const invalidYearDel = await app.request(
      `/api/watchlist/${vanguard.id}/annual-returns/abc`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(invalidYearDel.status).toBe(400);

    const delOk = await app.request(
      `/api/watchlist/${vanguard.id}/annual-returns/2023`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delOk.status).toBe(204);
    expect(await delOk.text()).toBe("");

    const delAgain = await app.request(
      `/api/watchlist/${vanguard.id}/annual-returns/2023`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delAgain.status).toBe(404);

    // 5. GET /api/watchlist/comparison con filtros combinados y query params vacíos
    const compAllRes = await app.request(
      "/api/watchlist/comparison?fromYear=2024&toYear=2025&onlyCommonYears=false&type=&tag=&portfolioFilter=",
      { headers: authHeaders() },
    );
    expect(compAllRes.status).toBe(200);
    const compAll = WatchlistComparisonResponseSchema.parse(
      await compAllRes.json(),
    );
    expect(compAll.years).toEqual([2024, 2025]);
    expect(compAll.availableTags).toEqual(["Europa", "Global", "Indexado"]);
    expect(compAll.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "iShares Core MSCI Europe",
      "Vanguard Global Stock",
    ]);

    const compInPortfolioRes = await app.request(
      "/api/watchlist/comparison?fromYear=2024&toYear=2025&onlyCommonYears=true&portfolioFilter=in_portfolio",
      { headers: authHeaders() },
    );
    expect(compInPortfolioRes.status).toBe(200);
    const compInPortfolio = WatchlistComparisonResponseSchema.parse(
      await compInPortfolioRes.json(),
    );
    expect(compInPortfolio.rows.map((r) => r.instrument.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Vanguard Global Stock",
    ]);
    expect(compInPortfolio.commonYearsCount).toBe(2);

    const compByTypeTagRes = await app.request(
      "/api/watchlist/comparison?type=etf&tag=indexado",
      { headers: authHeaders() },
    );
    expect(compByTypeTagRes.status).toBe(200);
    const compByTypeTag = WatchlistComparisonResponseSchema.parse(
      await compByTypeTagRes.json(),
    );
    expect(compByTypeTag.rows.map((r) => r.instrument.name)).toEqual([
      "iShares Core MSCI Europe",
    ]);
    expect(compByTypeTag.availableTags).toEqual([
      "Europa",
      "Global",
      "Indexado",
    ]);

    // fromYear > toYear -> 400 VALIDATION_ERROR
    const invalidRangeRes = await app.request(
      "/api/watchlist/comparison?fromYear=2025&toYear=2020",
      { headers: authHeaders() },
    );
    expect(invalidRangeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidRangeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("aislamiento patrimonial y de análisis absoluto: mutar /api/watchlist y sus rentabilidades anuales no altera /api/dashboard, /api/portfolio ni analysis_instruments", async () => {
    const demoRes = await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: true }),
    });
    expect(demoRes.status).toBe(200);

    const dashboardBefore = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioBefore = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();
    const instrumentsBefore = await (
      await app.request("/api/instruments", { headers: authHeaders() })
    ).json();
    const instrumentsCompBefore = await (
      await app.request("/api/instruments/comparison", { headers: authHeaders() })
    ).json();
    const analysisRowsBefore =
      await container.repositories.analysisInstruments.findAll("local-user");
    const analysisAnnualBefore =
      await container.repositories.instrumentAnnualReturns.findAll(
        "local-user",
      );

    const initWl = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: authHeaders() })
      ).json(),
    );
    const msciWl = initWl.instruments[0];

    const created = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Candidato Aislado",
            isin: "LU0690375182",
            type: "fund",
            terBps: 95,
            tags: ["Calidad"],
            links: [
              {
                provider: "morningstar",
                label: "Morningstar",
                url: "https://www.morningstar.es/es/",
              },
            ],
          }),
        })
      ).json(),
    );

    // Mutaciones anuales (individual, batch, consulta comparador, borrado de año)
    const putSingle = await app.request(
      `/api/watchlist/${created.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [
            { year: 2023, returnBps: 1500 },
            { year: 2024, returnBps: 1850 },
          ],
          deletions: [],
        }),
      },
    );
    expect(putSingle.status).toBe(200);

    const putBatch = await app.request(
      "/api/watchlist/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: msciWl?.id ?? "", returnBps: 1120 },
            { instrumentId: created.id, returnBps: 980 },
          ],
        }),
      },
    );
    expect(putBatch.status).toBe(200);

    const compRes = await app.request(
      "/api/watchlist/comparison?fromYear=2023&toYear=2026",
      { headers: authHeaders() },
    );
    expect(compRes.status).toBe(200);

    const delAnnual = await app.request(
      `/api/watchlist/${created.id}/annual-returns/2023`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delAnnual.status).toBe(204);

    await app.request(`/api/watchlist/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ notes: "Solo seguimiento" }),
    });
    await app.request(`/api/watchlist/${created.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });

    const dashboardAfter = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioAfter = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();
    const instrumentsAfter = await (
      await app.request("/api/instruments", { headers: authHeaders() })
    ).json();
    const instrumentsCompAfter = await (
      await app.request("/api/instruments/comparison", { headers: authHeaders() })
    ).json();
    const analysisRowsAfter =
      await container.repositories.analysisInstruments.findAll("local-user");
    const analysisAnnualAfter =
      await container.repositories.instrumentAnnualReturns.findAll(
        "local-user",
      );

    expect(dashboardAfter).toEqual(dashboardBefore);
    expect(portfolioAfter).toEqual(portfolioBefore);
    expect(instrumentsAfter).toEqual(instrumentsBefore);
    expect(instrumentsCompAfter).toEqual(instrumentsCompBefore);
    expect(analysisRowsAfter).toEqual(analysisRowsBefore);
    expect(analysisAnnualAfter).toEqual(analysisAnnualBefore);
  });
});
