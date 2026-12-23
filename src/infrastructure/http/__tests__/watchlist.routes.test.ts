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
  CsvImportApplyResponseSchema,
  CsvImportPreviewResponseSchema,
  InstrumentComparisonResponseSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsResponseSchema,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";
import {
  CopyWatchlistToAnalysisResponseSchema,
  ListWatchlistInstrumentsResponseSchema,
  WatchlistComparisonResponseSchema,
  WatchlistDetailResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Rutas HTTP /api/watchlist (Spec 14 — S32)", () => {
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

  it("aplica todos los middlewares OWASP: 401 sin cookie, 403 sin Host/Origin/CSRF X-Cierre-Client y sin stack traces", async () => {
    const unauthGet = await app.request("/api/watchlist", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthGet.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthGet.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const badHost = await app.request("/api/watchlist", {
      headers: {
        Host: "evil.example.com:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(badHost.status).toBe(403);
    expect(ApiErrorSchema.parse(await badHost.json()).code).toBe("FORBIDDEN");

    const noCsrfPost = await app.request("/api/watchlist", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "Sin CSRF", type: "fund" }),
    });
    expect(noCsrfPost.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPost.json()).code).toBe(
      "FORBIDDEN",
    );

    const badOriginPatch = await app.request(
      "/api/watchlist/00000000-0000-4000-8000-000000000000",
      {
        method: "PATCH",
        headers: {
          Host: "127.0.0.1:3456",
          Origin: "https://evil.example.com",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Bad Origin" }),
      },
    );
    expect(badOriginPatch.status).toBe(403);
    expect(ApiErrorSchema.parse(await badOriginPatch.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDelete = await app.request(
      "/api/watchlist/00000000-0000-4000-8000-000000000000",
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfDelete.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfDelete.json()).code).toBe(
      "FORBIDDEN",
    );

    const unauthComparison = await app.request("/api/watchlist/comparison", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthComparison.status).toBe(401);

    const badHostComparison = await app.request("/api/watchlist/comparison", {
      headers: {
        Host: "evil.example.com:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(badHostComparison.status).toBe(403);

    const noCsrfBatch = await app.request(
      "/api/watchlist/annual-returns/by-year",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ year: 2025, entries: [] }),
      },
    );
    expect(noCsrfBatch.status).toBe(403);

    const noCsrfAnnualUpsert = await app.request(
      "/api/watchlist/00000000-0000-4000-8000-000000000000/annual-returns",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ entries: [], deletions: [] }),
      },
    );
    expect(noCsrfAnnualUpsert.status).toBe(403);

    const noCsrfAnnualDelete = await app.request(
      "/api/watchlist/00000000-0000-4000-8000-000000000000/annual-returns/2025",
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfAnnualDelete.status).toBe(403);
  });

  it("ejecuta CRUD completo en /api/watchlist: semilla MSCI World, links https://, tags deduplicados, inPortfolio por ISIN, validaciones 400/404 y bloqueo 409 solo para MSCI World", async () => {
    // 1. GET inicial siembra MSCI World (2001-2025)
    const initRes = await app.request("/api/watchlist", {
      headers: authHeaders(),
    });
    expect(initRes.status).toBe(200);
    const initList = ListWatchlistInstrumentsResponseSchema.parse(
      await initRes.json(),
    );
    expect(initList.instruments).toHaveLength(1);
    const msci = initList.instruments[0];
    expect(msci?.isBenchmark).toBe(true);
    expect(msci?.benchmarkKey).toBe("msci_world_eur");
    expect(msci?.annualYearsCount).toBe(25);
    expect(msci?.firstYear).toBe(2001);
    expect(msci?.lastYear).toBe(2025);

    // 2. Crear vehículo en Cartera para comprobar detección inPortfolio por ISIN
    const vehicle = VehicleDtoSchema.parse(
      await (
        await app.request("/api/vehicles", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Vanguard Cartera Real",
            isinOrTicker: "IE00B03HD191",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 100_000,
            startMonth: "2026-01",
          }),
        })
      ).json(),
    );

    // 3. Validaciones OWASP: URL http:// o javascript: -> 400 VALIDATION_ERROR sin stack
    for (const badUrl of [
      "http://www.morningstar.es/es/",
      "javascript:alert(1)",
      "https://user:pass@example.com/secret",
    ]) {
      const badLinkRes = await app.request("/api/watchlist", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: "URL Peligrosa",
          type: "fund",
          links: [{ provider: "other", label: "Malo", url: badUrl }],
        }),
      });
      expect(badLinkRes.status).toBe(400);
      const raw = await badLinkRes.text();
      expect(raw).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // 4. Alta enriquecida válida -> 201 con inPortfolio=true por ISIN
    const createRes = await app.request("/api/watchlist", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock Index",
        isin: "ie00b03hd191",
        ticker: "vgsi",
        morningstarId: "f00000xxxx",
        type: "fund",
        assetManager: "Vanguard",
        terBps: 18,
        benchmarkInstrumentId: msci?.id ?? null,
        benchmarkLabel: "MSCI World NR EUR",
        description: "Fondo indexado global",
        notes: "Comisión muy competitiva",
        links: [
          {
            provider: "morningstar",
            label: "Morningstar",
            url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000XXXX",
          },
        ],
        tags: ["Indexado", "indexado", "Global"],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = WatchlistInstrumentDtoSchema.parse(await createRes.json());
    expect(created.isin).toBe("IE00B03HD191");
    expect(created.ticker).toBe("VGSI");
    expect(created.morningstarId).toBe("F00000XXXX");
    expect(created.terBps).toBe(18);
    expect(created.benchmarkInstrumentName).toBe(
      "MSCI World (EUR, Acumulación)",
    );
    expect(created.inPortfolio).toBe(true);
    expect(created.matchedVehicleId).toBe(vehicle.id);
    expect(created.matchedVehicleName).toBe("Vanguard Cartera Real");
    expect(created.links).toHaveLength(1);
    expect(created.tags).toEqual(["Global", "Indexado"]);

    // 5. PATCH parcial -> 200 preservando links y tags
    clock.setIso("2026-03-04T10:00:00.000Z");
    const patchRes = await app.request(`/api/watchlist/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ terBps: 15 }),
    });
    expect(patchRes.status).toBe(200);
    const patched = WatchlistInstrumentDtoSchema.parse(await patchRes.json());
    expect(patched.terBps).toBe(15);
    expect(patched.links).toHaveLength(1);
    expect(patched.tags).toEqual(["Global", "Indexado"]);
    expect(patched.updatedAt).toBe("2026-03-04T10:00:00.000Z");

    // 6. UUID inválido y payload vacío -> 400; ID inexistente -> 404
    expect(
      (
        await app.request("/api/watchlist/no-es-uuid", {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ name: "X" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(`/api/watchlist/${created.id}`, {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(
          "/api/watchlist/99999999-9999-4999-8999-999999999999",
          {
            method: "PATCH",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ name: "Inexistente" }),
          },
        )
      ).status,
    ).toBe(404);

    // 6b. Cambiar tipo de MSCI World del sistema -> 400 VALIDATION_ERROR
    const changeMsciTypeRes = await app.request(
      `/api/watchlist/${msci?.id ?? ""}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ type: "fund" }),
      },
    );
    expect(changeMsciTypeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await changeMsciTypeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // 6c. Degradar tipo de índice propio referenciado limpia benchmarkInstrumentId y mantiene editable el dependiente
    const customIdxHttp = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ name: "Nasdaq 100 EUR", type: "index" }),
        })
      ).json(),
    );
    const dependentHttp = WatchlistInstrumentDtoSchema.parse(
      await (
        await app.request("/api/watchlist", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "ETF Nasdaq 100",
            type: "etf",
            benchmarkInstrumentId: customIdxHttp.id,
          }),
        })
      ).json(),
    );
    expect(dependentHttp.benchmarkInstrumentId).toBe(customIdxHttp.id);

    const downgradeRes = await app.request(
      `/api/watchlist/${customIdxHttp.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ type: "etf" }),
      },
    );
    expect(downgradeRes.status).toBe(200);

    const patchDepRes = await app.request(
      `/api/watchlist/${dependentHttp.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ notes: "Editable sin 400" }),
      },
    );
    expect(patchDepRes.status).toBe(200);
    const patchedDep = WatchlistInstrumentDtoSchema.parse(
      await patchDepRes.json(),
    );
    expect(patchedDep.benchmarkInstrumentId).toBeNull();
    expect(patchedDep.notes).toBe("Editable sin 400");

    // 7. DELETE sobre MSCI World -> 409 CONFLICT
    const deleteMsciRes = await app.request(
      `/api/watchlist/${msci?.id ?? ""}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteMsciRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await deleteMsciRes.json()).code).toBe(
      "CONFLICT",
    );

    // 8. DELETE sobre instrumento de usuario -> 204
    const deleteUserRes = await app.request(`/api/watchlist/${created.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteUserRes.status).toBe(204);
    expect(await deleteUserRes.text()).toBe("");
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
      headers: authHeaders(),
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

  it("expone endpoints mensuales, CSV (Yahoo/Investing), detalle Regla 2B y copia atómica a Análisis con seguridad OWASP (Spec 15 — S35)", async () => {
    const fakeId = "00000000-0000-4000-8000-000000000000";

    // OWASP: 401 sin cookie y 403 sin CSRF X-Cierre-Client en las nuevas rutas
    const unauthDetail = await app.request(`/api/watchlist/${fakeId}/detail`, {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthDetail.status).toBe(401);

    const noCsrfCopy = await app.request(
      `/api/watchlist/${fakeId}/copy-to-analysis`,
      {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ targetVehicleId: fakeId }),
      },
    );
    expect(noCsrfCopy.status).toBe(403);

    const noCsrfMonthly = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entries: [{ yearMonth: "2025-01", closePrice: "100", returnBps: null }],
        }),
      },
    );
    expect(noCsrfMonthly.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfMonthly.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDeleteMonthly = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns/2025-01`,
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfDeleteMonthly.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfDeleteMonthly.json()).code).toBe(
      "FORBIDDEN",
    );

    for (const csvPath of [
      `/api/watchlist/${fakeId}/import-csv/preview`,
      `/api/watchlist/${fakeId}/import-csv/apply`,
    ]) {
      const noCsrfCsv = await app.request(csvPath, {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: "Date,Adj Close\n2025-01-01,100",
        }),
      });
      expect(noCsrfCsv.status).toBe(403);
      expect(ApiErrorSchema.parse(await noCsrfCsv.json()).code).toBe(
        "FORBIDDEN",
      );
    }

    // Validación HTTP 400 (ApiErrorSchema) para yearMonth y targetVehicleId inválidos
    const invalidYmDeleteRes = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns/2025-13`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(invalidYmDeleteRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidYmDeleteRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const invalidTargetCopyRes = await app.request(
      `/api/watchlist/${fakeId}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: "no-es-uuid" }),
      },
    );
    expect(invalidTargetCopyRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidTargetCopyRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Crear vehículo en Cartera + instrumento en Watchlist
    const vehicleRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "iShares Core MSCI World Cartera",
        isinOrTicker: "IE00B4L5Y983",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2024-01",
      }),
    });
    expect(vehicleRes.status).toBe(201);
    const vehicle = VehicleDtoSchema.parse(await vehicleRes.json());

    const createWlRes = await app.request("/api/watchlist", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "iShares Core MSCI World Watchlist",
        isin: "IE00B4L5Y983",
        ticker: "IWDA.AS",
        type: "etf",
        tags: ["Core"],
      }),
    });
    expect(createWlRes.status).toBe(201);
    const wl = WatchlistInstrumentDtoSchema.parse(await createWlRes.json());

    // PUT /:id/monthly-returns
    const putMonthlyRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [
            { yearMonth: "2024-12", closePrice: "100.000", returnBps: null },
            { yearMonth: "2025-01", closePrice: "102.000", returnBps: null },
          ],
          deletions: [],
        }),
      },
    );
    expect(putMonthlyRes.status).toBe(200);
    expect(UpsertMonthlyReturnsResponseSchema.parse(await putMonthlyRes.json())).toEqual({
      instrumentId: wl.id,
      upsertedCount: 2,
      deletedCount: 0,
    });

    // DELETE /:id/monthly-returns/:yearMonth
    const delMonthlyRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns/2025-01`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delMonthlyRes.status).toBe(204);

    const delMissingRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns/2025-01`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delMissingRes.status).toBe(404);

    // POST /:id/import-csv/preview + apply (Yahoo Finance Adj Close 12 meses 2025)
    const yahooLines = [
      "Date,Open,High,Low,Close,Adj Close,Volume",
      "2024-12-01,100,101,99,99.5,100.000000,1000",
      "2025-01-01,100,102,99,100.5,101.000000,1000",
      "2025-02-01,101,103,100,101.5,102.010000,1000",
      "2025-03-01,102,104,101,102.5,103.030100,1000",
      "2025-04-01,103,105,102,103.5,104.060401,1000",
      "2025-05-01,104,106,103,104.5,105.101005,1000",
      "2025-06-01,105,107,104,105.5,106.152015,1000",
      "2025-07-01,106,108,105,106.5,107.213535,1000",
      "2025-08-01,107,109,106,107.5,108.285670,1000",
      "2025-09-01,108,110,107,108.5,109.368527,1000",
      "2025-10-01,109,111,108,109.5,110.462212,1000",
      "2025-11-01,110,112,109,110.5,111.566834,1000",
      "2025-12-01,111,113,110,111.5,112.682502,1000",
    ].join("\n");

    const previewRes = await app.request(
      `/api/watchlist/${wl.id}/import-csv/preview`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: yahooLines,
        }),
      },
    );
    expect(previewRes.status).toBe(200);
    const previewBody = CsvImportPreviewResponseSchema.parse(
      await previewRes.json(),
    );
    expect(previewBody.isValid).toBe(true);
    expect(previewBody.detectedGranularity).toBe("monthly");
    expect(previewBody.overwriteCount).toBe(1); // 2024-12 ya existía
    expect(previewBody.newCount).toBe(12);

    const applyRes = await app.request(
      `/api/watchlist/${wl.id}/import-csv/apply`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: yahooLines,
        }),
      },
    );
    expect(applyRes.status).toBe(200);
    expect(CsvImportApplyResponseSchema.parse(await applyRes.json())).toEqual({
      importedCount: 13,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      granularity: "monthly",
    });

    // GET /:id/detail?year=2025 -> Regla 2B compuesto 12m = +1268 bps
    const detailRes = await app.request(
      `/api/watchlist/${wl.id}/detail?year=2025`,
      { headers: authHeaders() },
    );
    expect(detailRes.status).toBe(200);
    const detail = WatchlistDetailResponseSchema.parse(await detailRes.json());
    expect(detail.selectedYear).toBe(2025);
    expect(detail.instrument.monthlyRecordsCount).toBe(13);
    const row2025 = detail.yearRows.find((r) => r.year === 2025);
    expect(row2025?.annualOrigin).toBe("computed_monthly");
    expect(row2025?.effectiveAnnualReturnBps).toBe(1268);

    // GET /api/watchlist/comparison refleja Regla 2B (+1268 bps)
    const compRes = await app.request(
      "/api/watchlist/comparison?fromYear=2025&toYear=2025",
      { headers: authHeaders() },
    );
    expect(compRes.status).toBe(200);
    const comp = WatchlistComparisonResponseSchema.parse(await compRes.json());
    const wlCompRow = comp.rows.find((r) => r.instrument.id === wl.id);
    expect(wlCompRow?.cellsByYear["2025"]?.returnBps).toBe(1268);
    expect(wlCompRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    // POST /:id/copy-to-analysis sobre MSCI World -> 409 CONFLICT
    const listBefore = ListWatchlistInstrumentsResponseSchema.parse(
      await (await app.request("/api/watchlist", { headers: authHeaders() })).json(),
    );
    const msci = listBefore.instruments.find((i) => i.isBenchmark);
    const copyBenchmarkRes = await app.request(
      `/api/watchlist/${msci?.id ?? ""}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: vehicle.id }),
      },
    );
    expect(copyBenchmarkRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await copyBenchmarkRes.json()).code).toBe(
      "CONFLICT",
    );

    // POST /:id/copy-to-analysis con vehículo inexistente -> 404
    const copyMissingVehicleRes = await app.request(
      `/api/watchlist/${wl.id}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: fakeId }),
      },
    );
    expect(copyMissingVehicleRes.status).toBe(404);

    // POST /:id/copy-to-analysis válido -> 200, aparece en /api/instruments/comparison y sigue en /api/watchlist
    const copyOkRes = await app.request(
      `/api/watchlist/${wl.id}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          targetVehicleId: vehicle.id,
          conflictPolicy: "overwrite_conflicts",
          linkVehicle: true,
        }),
      },
    );
    expect(copyOkRes.status).toBe(200);
    const copyBody = CopyWatchlistToAnalysisResponseSchema.parse(
      await copyOkRes.json(),
    );
    expect(copyBody.analysisInstrumentCreated).toBe(true);
    expect(copyBody.monthlyCopiedCount).toBe(13);

    const analysisCompRes = await app.request(
      "/api/instruments/comparison?fromYear=2025&toYear=2025",
      { headers: authHeaders() },
    );
    expect(analysisCompRes.status).toBe(200);
    const analysisComp = InstrumentComparisonResponseSchema.parse(
      await analysisCompRes.json(),
    );
    const copiedRow = analysisComp.rows.find(
      (r) => r.instrument.id === copyBody.analysisInstrumentId,
    );
    expect(copiedRow?.cellsByYear["2025"]?.returnBps).toBe(1268);
    expect(copiedRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    // El instrumento permanece intacto en Watchlist con linkedVehicleId actualizado
    const detailAfterCopyRes = await app.request(
      `/api/watchlist/${wl.id}/detail?year=2025`,
      { headers: authHeaders() },
    );
    expect(detailAfterCopyRes.status).toBe(200);
    const detailAfterCopy = WatchlistDetailResponseSchema.parse(
      await detailAfterCopyRes.json(),
    );
    expect(detailAfterCopy.instrument.linkedVehicleId).toBe(vehicle.id);
    expect(detailAfterCopy.instrument.monthlyRecordsCount).toBe(13);
  });
});
