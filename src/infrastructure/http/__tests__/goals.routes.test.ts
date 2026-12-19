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
import { AccountDtoSchema } from "@/shared/contracts/accounts.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  GetAnnualGoalsResponseSchema,
  GoalDtoSchema,
} from "@/shared/contracts/goals.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

const MISSING_UUID = "99999999-9999-4999-8999-999999999999";

describe("Rutas HTTP /api/goals (S18)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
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

  async function createAccountViaHttp(name: string, initialBalanceCents = 0) {
    const res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name,
        institution: "ING",
        type: "checking",
        initialBalanceCents,
        startMonth: "2026-01",
      }),
    });
    expect(res.status).toBe(201);
    return AccountDtoSchema.parse(await res.json());
  }

  async function createVehicleViaHttp(name: string, initialValueCents = 0) {
    const res = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents,
        startMonth: "2026-01",
      }),
    });
    expect(res.status).toBe(201);
    return VehicleDtoSchema.parse(await res.json());
  }

  it("exige cookie de sesión (401) en todos los endpoints y cabeceras CSRF (403) en mutaciones", async () => {
    const resGet = await app.request("/api/goals", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(resGet.status).toBe(401);
    expect(ApiErrorSchema.parse(await resGet.json()).code).toBe("UNAUTHORIZED");

    const resPostNoCsrf = await app.request("/api/goals", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        year: 2026,
        name: "Sin CSRF",
        type: "annual_savings",
        scope: "global",
        targetCents: 100_000,
      }),
    });
    expect(resPostNoCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await resPostNoCsrf.json()).code).toBe(
      "FORBIDDEN",
    );

    const resDelete = await app.request(`/api/goals/${MISSING_UUID}`, {
      method: "DELETE",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(resDelete.status).toBe(401);
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace ante entradas inválidas y 404 NOT_FOUND en recursos inexistentes o ajenos", async () => {
    const badYearRes = await app.request("/api/goals?year=abc", {
      headers: authHeaders(),
    });
    expect(badYearRes.status).toBe(400);
    const badYearRaw = await badYearRes.text();
    expect(badYearRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badYearRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const badCompatRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Techo en vehículos",
        type: "spending_cap",
        scope: "vehicle_types",
        scopeIds: ["fund"],
        targetCents: 500_000,
      }),
    });
    expect(badCompatRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badCompatRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const missingScopeRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Cuenta inexistente",
        type: "annual_savings",
        scope: "accounts",
        scopeIds: [MISSING_UUID],
        targetCents: 500_000,
      }),
    });
    expect(missingScopeRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await missingScopeRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const badIdPatch = await app.request("/api/goals/not-a-uuid", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Editado" }),
    });
    expect(badIdPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await badIdPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const badIdDelete = await app.request("/api/goals/not-a-uuid", {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(badIdDelete.status).toBe(400);
    expect(ApiErrorSchema.parse(await badIdDelete.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const ownGoal = await container.useCases.goals.create.execute(
      "local-user",
      {
        year: 2026,
        name: "Ahorro con previo",
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000,
        priorAccumulatedCents: 100_000,
      },
    );

    const emptyPatch = await app.request(`/api/goals/${ownGoal.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await emptyPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const incompatiblePatch = await app.request(`/api/goals/${ownGoal.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ type: "net_worth_target" }),
    });
    expect(incompatiblePatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await incompatiblePatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Objetivo de otro usuario -> 404 en PATCH y DELETE
    const foreignGoal = await container.useCases.goals.create.execute(
      "other-user",
      {
        year: 2026,
        name: "Objetivo Ajeno",
        type: "annual_savings",
        scope: "global",
        targetCents: 100_000,
      },
    );

    const foreignPatch = await app.request(`/api/goals/${foreignGoal.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Intento edición" }),
    });
    expect(foreignPatch.status).toBe(404);

    const foreignDelete = await app.request(`/api/goals/${foreignGoal.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(foreignDelete.status).toBe(404);
  });

  it("completa flujo CRUD HTTP (POST 201, GET 200, PATCH 200, DELETE 204) evaluando en vivo contra SQLite", async () => {
    const checking = await createAccountViaHttp("Cuenta Principal", 1_500_000);
    const fund = await createVehicleViaHttp("Vanguard Global", 3_000_000);

    // Flujo de marzo: ingreso 700k, gasto 200k -> ahorro neto = 500k; liquidez = 2.000k
    const flowRes = await app.request(
      `/api/monthly-flows/${checking.id}/2026-03`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 700_000,
          expenseCents: 200_000,
          adjustmentCents: 0,
        }),
      },
    );
    expect(flowRes.status).toBe(200);

    // Valoración de mayo del fondo: 3.600k -> patrimonio global = 2.000k + 3.600k = 5.600k
    const valRes = await app.request(`/api/valuations/${fund.id}/2026-05`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 3_600_000 }),
    });
    expect(valRes.status).toBe(200);

    // 1. POST /api/goals (annual_savings global)
    clock.setIso("2026-06-05T10:00:00.000Z");
    const createSavingsRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Ahorro 12k",
        type: "annual_savings",
        scope: "global",
        targetCents: 1_200_000,
        priorAccumulatedCents: 200_000,
      }),
    });
    expect(createSavingsRes.status).toBe(201);
    const createdSavings = GoalDtoSchema.parse(await createSavingsRes.json());
    expect(createdSavings.currentCents).toBe(700_000);
    expect(createdSavings.projectedYearEndCents).toBe(1_400_000);
    expect(createdSavings.status).toBe("ahead");

    // 2. POST /api/goals (net_worth_target vehicles)
    clock.setIso("2026-06-06T10:00:00.000Z");
    const createNetWorthRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Fondo a 35k",
        type: "net_worth_target",
        scope: "vehicles",
        scopeIds: [fund.id],
        targetCents: 3_500_000,
      }),
    });
    expect(createNetWorthRes.status).toBe(201);
    const createdNetWorth = GoalDtoSchema.parse(await createNetWorthRes.json());
    expect(createdNetWorth.currentCents).toBe(3_600_000);
    expect(createdNetWorth.remainingCents).toBe(0);
    expect(createdNetWorth.status).toBe("completed");
    expect(createdNetWorth.scopeLabels).toEqual(["Vanguard Global"]);

    // 3. GET /api/goals?year=2026
    const listRes = await app.request("/api/goals?year=2026", {
      headers: authHeaders(),
    });
    expect(listRes.status).toBe(200);
    const list = GetAnnualGoalsResponseSchema.parse(await listRes.json());
    expect(list.year).toBe(2026);
    expect(list.monthsElapsed).toBe(6);
    expect(list.expectedPaceRatio).toBe(0.5);
    expect(list.goals.map((g) => g.id)).toEqual([
      createdSavings.id,
      createdNetWorth.id,
    ]);
    expect(list.summary).toEqual({
      totalCount: 2,
      onTrackOrCompletedCount: 2,
      attentionNeededCount: 0,
    });

    // 4. PATCH /api/goals/:id (subir meta para que pase a behind)
    clock.setIso("2026-06-18T10:00:00.000Z");
    const patchRes = await app.request(`/api/goals/${createdSavings.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Ahorro 20k",
        targetCents: 2_000_000,
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = GoalDtoSchema.parse(await patchRes.json());
    expect(patched.name).toBe("Ahorro 20k");
    expect(patched.status).toBe("behind"); // 700k / 2000k = 35% vs 50%

    // 5. DELETE /api/goals/:id
    const deleteRes = await app.request(`/api/goals/${createdNetWorth.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteRes.status).toBe(204);
    expect(await deleteRes.text()).toBe("");

    // Verificar estado final con GET /api/goals (sin query param year -> año del reloj 2026)
    const afterDeleteRes = await app.request("/api/goals", {
      headers: authHeaders(),
    });
    expect(afterDeleteRes.status).toBe(200);
    const afterDelete = GetAnnualGoalsResponseSchema.parse(
      await afterDeleteRes.json(),
    );
    expect(afterDelete.goals).toHaveLength(1);
    expect(afterDelete.summary).toEqual({
      totalCount: 1,
      onTrackOrCompletedCount: 0,
      attentionNeededCount: 1,
    });
  });
});
