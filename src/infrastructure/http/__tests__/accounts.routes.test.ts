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
import { monthlyFlows } from "@/infrastructure/persistence/drizzle/schema";
import {
  AccountDtoSchema,
  ListAccountsResponseSchema,
} from "@/shared/contracts/accounts.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("Rutas HTTP /api/accounts", () => {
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

  it("exige sesión válida en GET /api/accounts (401) y cabecera CSRF en POST (403)", async () => {
    const unauth = await app.request("/api/accounts", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    const noCsrf = await app.request("/api/accounts", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Cuenta",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    expect(noCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");
  });

  it("POST /api/accounts crea una cuenta (201) y rechaza payload inválido o JSON malformado (400 VALIDATION_ERROR)", async () => {
    const createdRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Nómina",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 120_000,
        startMonth: "2026-01",
      }),
    });

    expect(createdRes.status).toBe(201);
    const created = AccountDtoSchema.parse(await createdRes.json());
    expect(created.name).toBe("Cuenta Nómina");
    expect(created.currentBalanceCents).toBe(120_000);
    expect(created.hasHistory).toBe(false);

    const invalidRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 10.5,
        startMonth: "2026-13",
      }),
    });
    expect(invalidRes.status).toBe(400);
    const invalidRaw = await invalidRes.text();
    expect(invalidRaw).not.toContain("stack");
    const invalidErr = ApiErrorSchema.parse(JSON.parse(invalidRaw));
    expect(invalidErr.code).toBe("VALIDATION_ERROR");

    const badJsonRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{json-roto",
    });
    expect(badJsonRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badJsonRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("GET /api/accounts lista cuentas, respeta includeArchived y rechaza query inválido (400)", async () => {
    const createActive = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Principal",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 50_000,
        startMonth: "2026-01",
      }),
    });
    expect(createActive.status).toBe(201);

    const createZero = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Secundaria",
        institution: "Revolut",
        type: "cash",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    const zeroAcc = AccountDtoSchema.parse(await createZero.json());

    const archiveRes = await app.request(`/api/accounts/${zeroAcc.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });
    expect(archiveRes.status).toBe(200);

    const activeListRes = await app.request("/api/accounts", {
      headers: authHeaders(),
    });
    expect(activeListRes.status).toBe(200);
    const activeList = ListAccountsResponseSchema.parse(
      await activeListRes.json(),
    );
    expect(activeList.accounts).toHaveLength(1);
    expect(activeList.totalActiveBalanceCents).toBe(50_000);

    const fullListRes = await app.request(
      "/api/accounts?includeArchived=true",
      {
        headers: authHeaders(),
      },
    );
    expect(fullListRes.status).toBe(200);
    const fullList = ListAccountsResponseSchema.parse(await fullListRes.json());
    expect(fullList.accounts).toHaveLength(2);
    expect(fullList.accounts[1]?.archivedAt).not.toBeNull();

    const badQueryRes = await app.request("/api/accounts?includeArchived=si", {
      headers: authHeaders(),
    });
    expect(badQueryRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badQueryRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("PATCH /api/accounts/:id actualiza campos (200), rechaza body vacío (400) y devuelve 404 si no existe", async () => {
    const createRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta A",
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 10_000,
        startMonth: "2026-01",
      }),
    });
    const created = AccountDtoSchema.parse(await createRes.json());

    clock.setIso("2026-03-05T11:00:00.000Z");
    const patchRes = await app.request(`/api/accounts/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "Cuenta Renombrada" }),
    });
    expect(patchRes.status).toBe(200);
    const updated = AccountDtoSchema.parse(await patchRes.json());
    expect(updated.name).toBe("Cuenta Renombrada");
    expect(updated.updatedAt).toBe("2026-03-05T11:00:00.000Z");

    const emptyPatchRes = await app.request(`/api/accounts/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await emptyPatchRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundRes = await app.request(
      "/api/accounts/00000000-0000-4000-8000-000000000000",
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: "Inexistente" }),
      },
    );
    expect(notFoundRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("POST /api/accounts/:id/archive devuelve 409 ZERO_BALANCE_REQUIRED si saldo != 0 y permite archivar/reactivar con saldo 0", async () => {
    const createRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Con saldo",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 75_000,
        startMonth: "2026-01",
      }),
    });
    const created = AccountDtoSchema.parse(await createRes.json());

    const blockedRes = await app.request(`/api/accounts/${created.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });
    expect(blockedRes.status).toBe(409);
    const blockedErr = ApiErrorSchema.parse(await blockedRes.json());
    expect(blockedErr.code).toBe("ZERO_BALANCE_REQUIRED");
    expect(blockedErr.details).toEqual({ currentBalanceCents: 75_000 });

    // Llevamos saldo inicial a 0 y archivamos
    await app.request(`/api/accounts/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ initialBalanceCents: 0 }),
    });

    clock.setIso("2026-03-08T09:00:00.000Z");
    const archivedRes = await app.request(
      `/api/accounts/${created.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(archivedRes.status).toBe(200);
    const archived = AccountDtoSchema.parse(await archivedRes.json());
    expect(archived.archivedAt).toBe("2026-03-08T09:00:00.000Z");

    clock.setIso("2026-03-09T09:00:00.000Z");
    const unarchivedRes = await app.request(
      `/api/accounts/${created.id}/unarchive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(unarchivedRes.status).toBe(200);
    const unarchived = AccountDtoSchema.parse(await unarchivedRes.json());
    expect(unarchived.archivedAt).toBeNull();
  });

  it("DELETE /api/accounts/:id devuelve 409 HISTORY_EXISTS con historial y 204 sin historial", async () => {
    const withHistRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Con historial",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    const withHist = AccountDtoSchema.parse(await withHistRes.json());

    await container.db.insert(monthlyFlows).values({
      id: "flow-http-1",
      userId: "local-user",
      accountId: withHist.id,
      yearMonth: "2026-01",
      incomeCents: 100_000,
      expenseCents: 100_000,
      adjustmentCents: 0,
      isClosed: true,
      updatedAt: "2026-01-31T00:00:00.000Z",
    });

    const blockedDelete = await app.request(`/api/accounts/${withHist.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(blockedDelete.status).toBe(409);
    expect(ApiErrorSchema.parse(await blockedDelete.json()).code).toBe(
      "HISTORY_EXISTS",
    );

    const cleanRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Sin historial",
        institution: "N26",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    const clean = AccountDtoSchema.parse(await cleanRes.json());

    const deleteOk = await app.request(`/api/accounts/${clean.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteOk.status).toBe(204);
    expect(await deleteOk.text()).toBe("");
  });

  it("POST y PATCH /api/accounts persisten y limpian bucketKey y kidRiskLevel", async () => {
    const createRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Remunerada",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 0,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = AccountDtoSchema.parse(await createRes.json());
    expect(created.bucketKey).toBe("safety_liquidity");
    expect(created.kidRiskLevel).toBe(0);

    const patchRes = await app.request(`/api/accounts/${created.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ bucketKey: null, kidRiskLevel: 1 }),
    });
    expect(patchRes.status).toBe(200);
    const patched = AccountDtoSchema.parse(await patchRes.json());
    expect(patched.bucketKey).toBeNull();
    expect(patched.kidRiskLevel).toBe(1);
  });

  it("rechaza con 400 VALIDATION_ERROR parámetros :id que no son UUID en PATCH/archive/unarchive/DELETE", async () => {
    const patchRes = await app.request("/api/accounts/not-a-uuid", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name: "X" }),
    });
    expect(patchRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await patchRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const archiveRes = await app.request("/api/accounts/not-a-uuid/archive", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(archiveRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await archiveRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const unarchiveRes = await app.request(
      "/api/accounts/not-a-uuid/unarchive",
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(unarchiveRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await unarchiveRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const deleteRes = await app.request("/api/accounts/not-a-uuid", {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(deleteRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await deleteRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });
});
