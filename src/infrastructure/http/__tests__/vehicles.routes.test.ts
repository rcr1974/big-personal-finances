import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import { createContainer, type AppContainer } from "@/infrastructure/di/container";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  ListVehiclesResponseSchema,
  VEHICLE_DUPLICATE_ACTIVE_CODE,
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/vehicles", () => {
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

  it("exige sesión válida en GET /api/vehicles (401) y cabecera CSRF en POST (403)", async () => {
    const unauth = await app.request("/api/vehicles", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    const noCsrf = await app.request("/api/vehicles", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "MSCI World",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    });
    expect(noCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");
  });

  it("POST /api/vehicles crea vehículo (201) y rechaza initialValueCents < 0 (400 VALIDATION_ERROR)", async () => {
    const createdRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard MSCI World",
        isinOrTicker: "ie00b4l5y983",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 150_000,
        startMonth: "2026-01",
        infoUnits: "10",
        infoUnitPriceCents: 15_000,
      }),
    });

    expect(createdRes.status).toBe(201);
    const created = VehicleDtoSchema.parse(await createdRes.json());
    expect(created.isinOrTicker).toBe("IE00B4L5Y983");
    expect(created.currentValueCents).toBe(150_000);
    expect(created.infoUpdatedAt).toBe("2026-03-01T10:00:00.000Z");

    const invalidRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Negativo",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: -100,
        startMonth: "2026-01",
      }),
    });
    expect(invalidRes.status).toBe(400);
    const invalidRaw = await invalidRes.text();
    expect(invalidRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(invalidRaw)).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("GET /api/vehicles?type=etf&search=msci filtra resultados y devuelve availableInstitutions", async () => {
    await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "iShares Core MSCI World",
        isinOrTicker: "IE00B4L5Y983",
        type: "etf",
        institution: "Trade Republic",
        initialValueCents: 200_000,
        startMonth: "2026-01",
      }),
    });

    await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Renta Fija",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
      }),
    });

    const filteredRes = await app.request("/api/vehicles?type=etf&search=msci", {
      headers: authHeaders(),
    });
    expect(filteredRes.status).toBe(200);
    const filtered = ListVehiclesResponseSchema.parse(await filteredRes.json());
    expect(filtered.vehicles).toHaveLength(1);
    expect(filtered.vehicles[0]?.name).toBe("iShares Core MSCI World");
    expect(filtered.totalActiveValueCents).toBe(200_000);
    expect(filtered.availableInstitutions).toEqual([
      "MyInvestor",
      "Trade Republic",
    ]);

    const badTypeRes = await app.request("/api/vehicles?type=index", {
      headers: authHeaders(),
    });
    expect(badTypeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badTypeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("PATCH /api/vehicles/:id actualiza campos (200), rechaza vacío (400) y devuelve 404 si no existe", async () => {
    const createRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Global",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-01",
      }),
    });
    const created = VehicleDtoSchema.parse(await createRes.json());

    clock.setIso("2026-03-05T11:00:00.000Z");
    const patchRes = await app.request(`/api/vehicles/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Global Renombrado",
        infoUnits: "5.25",
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = VehicleDtoSchema.parse(await patchRes.json());
    expect(updated.name).toBe("Fondo Global Renombrado");
    expect(updated.infoUnits).toBe("5.25");
    expect(updated.infoUpdatedAt).toBe("2026-03-05T11:00:00.000Z");

    const emptyPatch = await app.request(`/api/vehicles/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await emptyPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFound = await app.request(
      "/api/vehicles/00000000-0000-4000-8000-000000000000",
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: "No existe" }),
      },
    );
    expect(notFound.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFound.json()).code).toBe("NOT_FOUND");
  });

  it("POST /api/vehicles/:id/archive devuelve 409 ZERO_BALANCE_REQUIRED si valor > 0 y permite archivar/reactivar con valor 0", async () => {
    const createRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "ETF Con Valor",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 75_000,
        startMonth: "2026-01",
      }),
    });
    const created = VehicleDtoSchema.parse(await createRes.json());

    const blockedRes = await app.request(
      `/api/vehicles/${created.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(blockedRes.status).toBe(409);
    const blockedErr = ApiErrorSchema.parse(await blockedRes.json());
    expect(blockedErr.code).toBe("ZERO_BALANCE_REQUIRED");
    expect(blockedErr.details).toEqual({ currentValueCents: 75_000 });

    await app.request(`/api/vehicles/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ initialValueCents: 0 }),
    });

    clock.setIso("2026-03-08T09:00:00.000Z");
    const archivedRes = await app.request(
      `/api/vehicles/${created.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(archivedRes.status).toBe(200);
    expect(VehicleDtoSchema.parse(await archivedRes.json()).archivedAt).toBe(
      "2026-03-08T09:00:00.000Z",
    );

    const unarchivedRes = await app.request(
      `/api/vehicles/${created.id}/unarchive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(unarchivedRes.status).toBe(200);
    expect(
      VehicleDtoSchema.parse(await unarchivedRes.json()).archivedAt,
    ).toBeNull();
  });

  it("DELETE /api/vehicles/:id devuelve 409 HISTORY_EXISTS con historial y 204 sin historial", async () => {
    const withHistRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Con historial",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    });
    const withHist = VehicleDtoSchema.parse(await withHistRes.json());

    await container.db.insert(valuations).values({
      id: "val-http-1",
      userId: "local-user",
      vehicleId: withHist.id,
      yearMonth: "2026-01",
      totalValueCents: 0,
      infoUnits: null,
      infoUnitPriceCents: null,
      updatedAt: "2026-01-31T00:00:00.000Z",
    });

    const blockedDelete = await app.request(`/api/vehicles/${withHist.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(blockedDelete.status).toBe(409);
    expect(ApiErrorSchema.parse(await blockedDelete.json()).code).toBe(
      "HISTORY_EXISTS",
    );

    const cleanRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Sin historial",
        type: "stock",
        institution: "Interactive Brokers",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    });
    const clean = VehicleDtoSchema.parse(await cleanRes.json());

    const deleteOk = await app.request(`/api/vehicles/${clean.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteOk.status).toBe(204);
    expect(await deleteOk.text()).toBe("");
  });

  it("POST y PATCH /api/vehicles persisten y limpian bucketKey y kidRiskLevel", async () => {
    const createRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 200_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = VehicleDtoSchema.parse(await createRes.json());
    expect(created.bucketKey).toBe("liquid_growth");
    expect(created.kidRiskLevel).toBe(4);

    const patchRes = await app.request(`/api/vehicles/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ bucketKey: null, kidRiskLevel: null }),
    });
    expect(patchRes.status).toBe(200);
    const patched = VehicleDtoSchema.parse(await patchRes.json());
    expect(patched.bucketKey).toBeNull();
    expect(patched.kidRiskLevel).toBeNull();
  });

  it("rechaza con 400 VALIDATION_ERROR parámetros :id que no son UUID en PATCH/archive/unarchive/DELETE", async () => {
    const patchRes = await app.request("/api/vehicles/not-a-uuid", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "X" }),
    });
    expect(patchRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await patchRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const archiveRes = await app.request("/api/vehicles/not-a-uuid/archive", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(archiveRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await archiveRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const unarchiveRes = await app.request(
      "/api/vehicles/not-a-uuid/unarchive",
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(unarchiveRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await unarchiveRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const deleteRes = await app.request("/api/vehicles/not-a-uuid", {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await deleteRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("POST/PATCH/unarchive devuelven 409 ante ISIN o ticker Yahoo duplicado (activo bloqueado y archivado confirmable)", async () => {
    const firstRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Azvalor Internacional",
        isinOrTicker: "ES0112611001",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "Azvalor",
        initialValueCents: 0,
        startMonth: "2026-01",
      }),
    });
    expect(firstRes.status).toBe(201);
    const first = VehicleDtoSchema.parse(await firstRes.json());

    // Duplicado contra vehículo activo -> 409 VEHICLE_DUPLICATE_ACTIVE
    const activeDupRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Azvalor Repetido",
        yahooTicker: "0p000171h9.f",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-02",
      }),
    });
    expect(activeDupRes.status).toBe(409);
    const activeDupRaw = await activeDupRes.text();
    expect(activeDupRaw).not.toContain("stack");
    const activeDupErr = ApiErrorSchema.parse(JSON.parse(activeDupRaw));
    expect(activeDupErr.code).toBe(VEHICLE_DUPLICATE_ACTIVE_CODE);
    expect(activeDupErr.message).toContain("activo");

    // Archivamos el primero -> crear con mismo ticker devuelve 409 VEHICLE_DUPLICATE_ARCHIVED
    const archiveRes = await app.request(`/api/vehicles/${first.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });
    expect(archiveRes.status).toBe(200);

    const archivedDupRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Azvalor Nuevo",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-03",
      }),
    });
    expect(archivedDupRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await archivedDupRes.json()).code).toBe(
      VEHICLE_DUPLICATE_ARCHIVED_CODE,
    );

    // Con allowArchivedDuplicate: true -> 201
    const confirmedRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Azvalor Nuevo",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-03",
        allowArchivedDuplicate: true,
      }),
    });
    expect(confirmedRes.status).toBe(201);

    // Intentar reactivar el archivado mientras el nuevo está activo -> 409 VEHICLE_DUPLICATE_ACTIVE
    const unarchiveDupRes = await app.request(
      `/api/vehicles/${first.id}/unarchive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(unarchiveDupRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await unarchiveDupRes.json()).code).toBe(
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
  });
});
