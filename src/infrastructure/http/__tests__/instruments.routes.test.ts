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
  AnalysisInstrumentDtoSchema,
  InstrumentComparisonResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/instruments (Spec 12 — S26)", () => {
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

  it("exige sesión válida en GET /api/instruments (401) y cabecera CSRF X-Cierre-Client en mutaciones (403)", async () => {
    const unauth = await app.request("/api/instruments", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    const noCsrfPost = await app.request("/api/instruments", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Fondo sin CSRF",
        type: "fund",
      }),
    });
    expect(noCsrfPost.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPost.json()).code).toBe("FORBIDDEN");

    const noCsrfPatch = await app.request(
      "/api/instruments/00000000-0000-4000-8000-000000000000",
      {
        method: "PATCH",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Sin CSRF" }),
      },
    );
    expect(noCsrfPatch.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPatch.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDelete = await app.request(
      "/api/instruments/00000000-0000-4000-8000-000000000000",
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
  });

  it("GET /api/instruments siembra MSCI World (2001–2025) de forma idempotente y ordena MSCI World primero", async () => {
    const firstRes = await app.request("/api/instruments", {
      headers: authHeaders(),
    });
    expect(firstRes.status).toBe(200);
    const firstList = ListAnalysisInstrumentsResponseSchema.parse(
      await firstRes.json(),
    );
    expect(firstList.instruments).toHaveLength(1);
    const msci = firstList.instruments[0];
    expect(msci?.name).toBe("MSCI World (EUR, Acumulación)");
    expect(msci?.isinOrTicker).toBe("NDDUWI · Índice neto EUR");
    expect(msci?.type).toBe("index");
    expect(msci?.isBenchmark).toBe(true);
    expect(msci?.benchmarkKey).toBe("msci_world_eur");
    expect(msci?.annualYearsCount).toBe(25);
    expect(msci?.monthlyRecordsCount).toBe(0);
    expect(msci?.firstYear).toBe(2001);
    expect(msci?.lastYear).toBe(2025);

    // Crear dos instrumentos para validar orden (MSCI World primero, resto alfabético)
    await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Zeta Renta Variable",
        type: "fund",
      }),
    });
    await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Alfa ETF Global",
        type: "etf",
      }),
    });

    const secondRes = await app.request("/api/instruments", {
      headers: authHeaders(),
    });
    expect(secondRes.status).toBe(200);
    const secondList = ListAnalysisInstrumentsResponseSchema.parse(
      await secondRes.json(),
    );
    expect(secondList.instruments.map((i) => i.name)).toEqual([
      "MSCI World (EUR, Acumulación)",
      "Alfa ETF Global",
      "Zeta Renta Variable",
    ]);
  });

  it("CRUD completo: POST (201/400/404), PATCH (200/400/404), DELETE (409 benchmark / 204 usuario) y ON DELETE SET NULL con vehículos", async () => {
    // 1. POST inválido -> 400 sin stack
    const invalidPost = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "   ",
        type: "fund",
      }),
    });
    expect(invalidPost.status).toBe(400);
    const invalidRaw = await invalidPost.text();
    expect(invalidRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(invalidRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    // 2. POST con linkedVehicleId inexistente -> 404
    const missingVehiclePost = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Huérfano",
        type: "fund",
        linkedVehicleId: "99999999-9999-4999-8999-999999999999",
      }),
    });
    expect(missingVehiclePost.status).toBe(404);
    expect(ApiErrorSchema.parse(await missingVehiclePost.json()).code).toBe(
      "NOT_FOUND",
    );

    // 3. Crear vehículo real y vincular instrumento
    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    });
    expect(vehRes.status).toBe(201);
    const vehicle = VehicleDtoSchema.parse(await vehRes.json());

    const createRes = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock (Análisis)",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        linkedVehicleId: vehicle.id,
        notes: "Seguimiento histórico",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = AnalysisInstrumentDtoSchema.parse(await createRes.json());
    expect(created.linkedVehicleId).toBe(vehicle.id);
    expect(created.linkedVehicleName).toBe("Vanguard Global Stock");

    // 4. PATCH actualización válida (200), payload vacío (400) y 404
    clock.setIso("2026-03-04T12:00:00.000Z");
    const patchRes = await app.request(`/api/instruments/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock Editado",
        notes: "Actualizado",
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = AnalysisInstrumentDtoSchema.parse(await patchRes.json());
    expect(updated.name).toBe("Vanguard Global Stock Editado");
    expect(updated.notes).toBe("Actualizado");
    expect(updated.linkedVehicleName).toBe("Vanguard Global Stock");
    expect(updated.updatedAt).toBe("2026-03-04T12:00:00.000Z");

    const emptyPatch = await app.request(`/api/instruments/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await emptyPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundPatch = await app.request(
      "/api/instruments/99999999-9999-4999-8999-999999999999",
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: "No existe" }),
      },
    );
    expect(notFoundPatch.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundPatch.json()).code).toBe(
      "NOT_FOUND",
    );

    // 4b. :id que no es UUID en PATCH / DELETE / PUT -> 400 VALIDATION_ERROR uniforme
    const invalidIdPatch = await app.request("/api/instruments/no-es-uuid", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Invalido" }),
    });
    expect(invalidIdPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidIdPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const invalidIdDelete = await app.request("/api/instruments/no-es-uuid", {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(invalidIdDelete.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidIdDelete.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const invalidIdPut = await app.request(
      "/api/instruments/no-es-uuid/annual-returns",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [{ year: 2025, returnBps: 500 }],
          deletions: [],
        }),
      },
    );
    expect(invalidIdPut.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidIdPut.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // 5. Borrar vehículo en Cartera -> ON DELETE SET NULL en análisis
    const deleteVehRes = await app.request(`/api/vehicles/${vehicle.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteVehRes.status).toBe(204);

    const listAfterVehDelete = ListAnalysisInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/instruments", { headers: authHeaders() })
      ).json(),
    );
    const benchmark = listAfterVehDelete.instruments.find((i) => i.isBenchmark);
    const unlinked = listAfterVehDelete.instruments.find(
      (i) => i.id === created.id,
    );
    expect(benchmark).toBeDefined();
    expect(unlinked?.linkedVehicleId).toBeNull();
    expect(unlinked?.linkedVehicleName).toBeNull();

    // 6. DELETE sobre MSCI World -> 409 CONFLICT
    const deleteBenchRes = await app.request(
      `/api/instruments/${benchmark?.id ?? ""}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteBenchRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await deleteBenchRes.json()).code).toBe(
      "CONFLICT",
    );

    // 7. DELETE sobre instrumento de usuario -> 204
    const deleteUserInstRes = await app.request(
      `/api/instruments/${created.id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteUserInstRes.status).toBe(204);
    expect(await deleteUserInstRes.text()).toBe("");
  });

  it("aislamiento patrimonial absoluto: las operaciones en /api/instruments no alteran /api/dashboard ni /api/portfolio", async () => {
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

    // Ejecutar ciclo completo de instrumentos (semilla MSCI World + crear + editar + borrar)
    const listRes = await app.request("/api/instruments", {
      headers: authHeaders(),
    });
    expect(listRes.status).toBe(200);

    const createdRes = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Comparativa Aislado",
        isinOrTicker: "LU0996182563",
        type: "fund",
      }),
    });
    expect(createdRes.status).toBe(201);
    const created = AnalysisInstrumentDtoSchema.parse(await createdRes.json());

    const patchRes = await app.request(`/api/instruments/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ notes: "Solo análisis" }),
    });
    expect(patchRes.status).toBe(200);

    const deleteRes = await app.request(`/api/instruments/${created.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteRes.status).toBe(204);

    const dashboardAfter = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioAfter = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();

    expect(dashboardAfter).toEqual(dashboardBefore);
    expect(portfolioAfter).toEqual(portfolioBefore);
  });

  it("exige sesión (401) en GET /comparison y CSRF (403) en PUT/DELETE de rentabilidades anuales (S27)", async () => {
    const unauthComparison = await app.request("/api/instruments/comparison", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthComparison.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthComparison.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfByYear = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          year: 2026,
          entries: [
            {
              instrumentId: "11111111-1111-4111-8111-111111111111",
              returnBps: 500,
            },
          ],
        }),
      },
    );
    expect(noCsrfByYear.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfByYear.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfByInstrument = await app.request(
      "/api/instruments/11111111-1111-4111-8111-111111111111/annual-returns",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entries: [{ year: 2026, returnBps: 500 }],
          deletions: [],
        }),
      },
    );
    expect(noCsrfByInstrument.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfByInstrument.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDeleteYear = await app.request(
      "/api/instruments/11111111-1111-4111-8111-111111111111/annual-returns/2025",
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfDeleteYear.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfDeleteYear.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("flujo completo S27: PUT /:id/annual-returns, PUT /annual-returns/by-year (atómico), DELETE /:id/annual-returns/:year y GET /comparison", async () => {
    // 1. GET /comparison en frío garantiza MSCI World 2001–2025 sin colisionar con /:id
    const initialCompRes = await app.request("/api/instruments/comparison", {
      headers: authHeaders(),
    });
    expect(initialCompRes.status).toBe(200);
    const initialComp = InstrumentComparisonResponseSchema.parse(
      await initialCompRes.json(),
    );
    expect(initialComp.availableMinYear).toBe(2001);
    expect(initialComp.availableMaxYear).toBe(2025);
    expect(initialComp.years).toHaveLength(25);
    expect(initialComp.rows).toHaveLength(1);
    const msciId = initialComp.rows[0]?.instrument.id ?? "";

    // Crear un fondo para comparar
    const createRes = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fidelity MSCI World Index",
        isinOrTicker: "IE00BYX5NX33",
        type: "fund",
      }),
    });
    expect(createRes.status).toBe(201);
    const fund = AnalysisInstrumentDtoSchema.parse(await createRes.json());

    // 2. PUT /:id/annual-returns (200, 400 y 404)
    const putFundRes = await app.request(
      `/api/instruments/${fund.id}/annual-returns`,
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
    expect(putFundRes.status).toBe(200);
    expect(
      UpsertAnnualReturnsResponseSchema.parse(await putFundRes.json()),
    ).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    const invalidPutEmpty = await app.request(
      `/api/instruments/${fund.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ entries: [], deletions: [] }),
      },
    );
    expect(invalidPutEmpty.status).toBe(400);
    const invalidPutText = await invalidPutEmpty.text();
    expect(invalidPutText).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(invalidPutText)).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundPut = await app.request(
      "/api/instruments/99999999-9999-4999-8999-999999999999/annual-returns",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [{ year: 2025, returnBps: 500 }],
          deletions: [],
        }),
      },
    );
    expect(notFoundPut.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundPut.json()).code).toBe(
      "NOT_FOUND",
    );

    // 3. PUT /annual-returns/by-year -> 404 atómico si falta un instrumentId (cero escrituras parciales)
    const missingBatchRes = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: msciId, returnBps: 1120 },
            {
              instrumentId: "99999999-9999-4999-8999-999999999999",
              returnBps: 900,
            },
          ],
        }),
      },
    );
    expect(missingBatchRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await missingBatchRes.json()).code).toBe(
      "NOT_FOUND",
    );

    // Confirmar que 2026 no se escribió en MSCI World
    const compAfterFailedBatch = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison?fromYear=2025", {
          headers: authHeaders(),
        })
      ).json(),
    );
    expect(compAfterFailedBatch.availableMaxYear).toBe(2025);

    // PUT /annual-returns/by-year válido (200)
    const okBatchRes = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: msciId, returnBps: 1120 },
            { instrumentId: fund.id, returnBps: 1095 },
          ],
        }),
      },
    );
    expect(okBatchRes.status).toBe(200);
    expect(
      UpsertAnnualReturnsByYearResponseSchema.parse(await okBatchRes.json()),
    ).toEqual({
      year: 2026,
      upsertedCount: 2,
    });

    // 4. DELETE /:id/annual-returns/:year (400 año inválido, 404 inexistente, 204 éxito)
    const invalidYearDel = await app.request(
      `/api/instruments/${fund.id}/annual-returns/abc`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(invalidYearDel.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidYearDel.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundYearDel = await app.request(
      `/api/instruments/${fund.id}/annual-returns/2020`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(notFoundYearDel.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundYearDel.json()).code).toBe(
      "NOT_FOUND",
    );

    const okDeleteRes = await app.request(
      `/api/instruments/${fund.id}/annual-returns/2024`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(okDeleteRes.status).toBe(204);
    expect(await okDeleteRes.text()).toBe("");

    // 5. GET /comparison con filtros (fromYear, toYear, onlyCommonYears) y hueco N/D en 2024
    const invalidRangeRes = await app.request(
      "/api/instruments/comparison?fromYear=2026&toYear=2023",
      { headers: authHeaders() },
    );
    expect(invalidRangeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidRangeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const compCommonRes = await app.request(
      "/api/instruments/comparison?fromYear=2023&toYear=2026&onlyCommonYears=true",
      { headers: authHeaders() },
    );
    expect(compCommonRes.status).toBe(200);
    const compCommon = InstrumentComparisonResponseSchema.parse(
      await compCommonRes.json(),
    );
    expect(compCommon.years).toEqual([2023, 2024, 2025, 2026]);
    expect(compCommon.onlyCommonYears).toBe(true);
    expect(compCommon.commonYearsCount).toBe(3); // 2023, 2025, 2026 (2024 es N/D en fund)
    expect(compCommon.rows[1]?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(compCommon.rows[1]?.base100ByYear["2024"]).toBeNull();
    expect(compCommon.rows[0]?.summary.yearsWithData).toBe(3);
    expect(compCommon.rows[1]?.summary.yearsWithData).toBe(3);
  });

  it("aislamiento patrimonial absoluto S27: cargas anuales batch, borrados y /comparison no alteran /api/dashboard ni /api/portfolio", async () => {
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

    const compInit = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison", {
          headers: authHeaders(),
        })
      ).json(),
    );
    const msciId = compInit.rows[0]?.instrument.id ?? "";

    const createdFund = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "ETF Aislado S27",
            type: "etf",
          }),
        })
      ).json(),
    );

    await app.request(`/api/instruments/${createdFund.id}/annual-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: [{ year: 2025, returnBps: 1450 }],
        deletions: [],
      }),
    });

    await app.request("/api/instruments/annual-returns/by-year", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        entries: [
          { instrumentId: msciId, returnBps: 980 },
          { instrumentId: createdFund.id, returnBps: 1020 },
        ],
      }),
    });

    await app.request(
      `/api/instruments/${createdFund.id}/annual-returns/2025`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );

    await app.request(
      "/api/instruments/comparison?fromYear=2020&toYear=2026&onlyCommonYears=true",
      { headers: authHeaders() },
    );

    const dashboardAfter = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioAfter = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();

    expect(dashboardAfter).toEqual(dashboardBefore);
    expect(portfolioAfter).toEqual(portfolioBefore);
  });
});
