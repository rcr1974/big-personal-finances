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
  ListAnalysisInstrumentsResponseSchema,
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
});
