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
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";
import {
  ListWatchlistInstrumentsResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Rutas HTTP /api/watchlist CRUD y OWASP (Spec 14 — S32)", () => {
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
});
