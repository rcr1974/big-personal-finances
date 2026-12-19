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
import { ValuationDtoSchema } from "@/shared/contracts/portfolio.contract";
import {
  ListVehiclesResponseSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/valuations (S12)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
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

  async function createVehicleViaHttp(overrides?: {
    name?: string;
    initialValueCents?: number;
    startMonth?: string;
  }) {
    const res = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: overrides?.name ?? "Vanguard Global Stock",
        isinOrTicker: "IE00B03HCZ61",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: overrides?.initialValueCents ?? 100_000,
        startMonth: overrides?.startMonth ?? "2026-09",
      }),
    });
    expect(res.status).toBe(201);
    return VehicleDtoSchema.parse(await res.json());
  }

  it("exige sesión válida (401) y cabecera CSRF X-Cierre-Client: web (403) en PUT y DELETE", async () => {
    const dummyId = "11111111-1111-4111-8111-111111111111";

    const unauthPut = await app.request(
      `/api/valuations/${dummyId}/2026-11`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ totalValueCents: 100_000 }),
      },
    );
    expect(unauthPut.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthPut.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfPut = await app.request(
      `/api/valuations/${dummyId}/2026-11`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ totalValueCents: 100_000 }),
      },
    );
    expect(noCsrfPut.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPut.json()).code).toBe("FORBIDDEN");

    const unauthDelete = await app.request(
      `/api/valuations/${dummyId}/2026-11`,
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
        },
      },
    );
    expect(unauthDelete.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthDelete.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfDelete = await app.request(
      `/api/valuations/${dummyId}/2026-11`,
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

  it("PUT /api/valuations/:vehicleId/:yearMonth devuelve 200 con ValuationDtoSchema, sincroniza vehículos y rechaza entradas inválidas (400) o vehículos ajenos (404)", async () => {
    const vehicle = await createVehicleViaHttp({
      initialValueCents: 100_000,
      startMonth: "2026-09",
    });

    clock.setIso("2026-11-30T17:00:00.000Z");
    const putNovRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-11`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          totalValueCents: 155_000,
          infoUnits: "15.5",
          infoUnitPriceCents: 10_000,
        }),
      },
    );
    expect(putNovRes.status).toBe(200);
    const novDto = ValuationDtoSchema.parse(await putNovRes.json());
    expect(novDto).toMatchObject({
      vehicleId: vehicle.id,
      yearMonth: "2026-11",
      totalValueCents: 155_000,
      infoUnits: "15.5",
      infoUnitPriceCents: 10_000,
      monthlyChangeCents: null,
      monthlyChangeRatio: null,
      updatedAt: "2026-11-30T17:00:00.000Z",
    });

    // Verificar sincronización reflejada en GET /api/vehicles
    const vehiclesAfterNovRes = await app.request("/api/vehicles", {
      headers: authHeaders(),
    });
    const vehiclesAfterNov = ListVehiclesResponseSchema.parse(
      await vehiclesAfterNovRes.json(),
    );
    expect(vehiclesAfterNov.vehicles[0]).toMatchObject({
      id: vehicle.id,
      currentValueCents: 155_000,
      infoUnits: "15.5",
      infoUnitPriceCents: 10_000,
      infoUpdatedAt: "2026-11-30T17:00:00.000Z",
    });

    // Valoración retroactiva en 2026-09 no sobrescribe info del vehículo
    clock.setIso("2026-12-01T10:00:00.000Z");
    const putSepRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-09`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          totalValueCents: 110_000,
          infoUnits: "11",
          infoUnitPriceCents: 10_000,
        }),
      },
    );
    expect(putSepRes.status).toBe(200);
    ValuationDtoSchema.parse(await putSepRes.json());

    const vehiclesAfterSepRes = await app.request("/api/vehicles", {
      headers: authHeaders(),
    });
    const vehiclesAfterSep = ListVehiclesResponseSchema.parse(
      await vehiclesAfterSepRes.json(),
    );
    expect(vehiclesAfterSep.vehicles[0]).toMatchObject({
      infoUnits: "15.5",
      infoUnitPriceCents: 10_000,
      infoUpdatedAt: "2026-11-30T17:00:00.000Z",
    });

    // totalValueCents: -1 -> 400 VALIDATION_ERROR sin stack trace
    const negativeRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-11`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: -1 }),
      },
    );
    expect(negativeRes.status).toBe(400);
    const negativeRaw = await negativeRes.text();
    expect(negativeRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(negativeRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    // vehicleId no UUID -> 400 VALIDATION_ERROR
    const badIdRes = await app.request("/api/valuations/not-a-uuid/2026-11", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 100_000 }),
    });
    expect(badIdRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badIdRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // yearMonth inválido -> 400 VALIDATION_ERROR
    const badMonthRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-13`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 100_000 }),
      },
    );
    expect(badMonthRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badMonthRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // yearMonth anterior a startMonth -> 400 VALIDATION_ERROR
    const beforeStartRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-08`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 100_000 }),
      },
    );
    expect(beforeStartRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await beforeStartRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Vehículo de otro usuario -> 404 NOT_FOUND
    const foreignVehicle = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "ING",
        initialValueCents: 50_000,
        startMonth: "2026-09",
      },
    );
    const foreignRes = await app.request(
      `/api/valuations/${foreignVehicle.id}/2026-11`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 60_000 }),
      },
    );
    expect(foreignRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("DELETE /api/valuations/:vehicleId/:yearMonth responde 204 sin cuerpo y 404 al repetir o con vehículo ajeno", async () => {
    const vehicle = await createVehicleViaHttp({
      initialValueCents: 100_000,
      startMonth: "2026-09",
    });

    await app.request(`/api/valuations/${vehicle.id}/2026-11`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 140_000 }),
    });

    const deleteRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-11`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteRes.status).toBe(204);
    expect(await deleteRes.text()).toBe("");

    // Repetir borrado -> 404 NOT_FOUND
    const repeatDeleteRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-11`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(repeatDeleteRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await repeatDeleteRes.json()).code).toBe(
      "NOT_FOUND",
    );

    // Parámetro inválido -> 400 VALIDATION_ERROR
    const badDeleteRes = await app.request(
      `/api/valuations/not-a-uuid/2026-11`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(badDeleteRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badDeleteRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Vehículo ajeno -> 404 NOT_FOUND
    const foreignVehicle = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "ING",
        initialValueCents: 50_000,
        startMonth: "2026-09",
      },
    );
    await container.useCases.valuations.upsert.execute(
      "other-user",
      foreignVehicle.id,
      "2026-11",
      { totalValueCents: 55_000 },
    );

    const foreignDeleteRes = await app.request(
      `/api/valuations/${foreignVehicle.id}/2026-11`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(foreignDeleteRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignDeleteRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("devuelve 409 CONFLICT al intentar crear, editar o borrar valoraciones de un vehículo archivado", async () => {
    const vehicle = await createVehicleViaHttp({
      initialValueCents: 100_000,
      startMonth: "2026-09",
    });

    const zeroValRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-10`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 0 }),
      },
    );
    expect(zeroValRes.status).toBe(200);

    const archiveRes = await app.request(
      `/api/vehicles/${vehicle.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(archiveRes.status).toBe(200);

    const putArchivedRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-11`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 50_000 }),
      },
    );
    expect(putArchivedRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await putArchivedRes.json()).code).toBe(
      "CONFLICT",
    );

    const deleteArchivedRes = await app.request(
      `/api/valuations/${vehicle.id}/2026-10`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteArchivedRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await deleteArchivedRes.json()).code).toBe(
      "CONFLICT",
    );
  });
});
