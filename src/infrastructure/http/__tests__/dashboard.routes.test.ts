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
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Ruta HTTP GET /api/dashboard (S20)", () => {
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

  it("exige cookie de sesión (401 UNAUTHORIZED) en GET /api/dashboard", async () => {
    const res = await app.request("/api/dashboard", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });

    expect(res.status).toBe(401);
    expect(ApiErrorSchema.parse(await res.json()).code).toBe("UNAUTHORIZED");
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace cuando range es inválido", async () => {
    const res = await app.request("/api/dashboard?range=invalido", {
      headers: authHeaders(),
    });

    expect(res.status).toBe(400);
    const raw = await res.text();
    expect(raw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe("VALIDATION_ERROR");
  });

  it("devuelve 200 con snapshot vacío cuando el usuario no tiene datos", async () => {
    const res = await app.request("/api/dashboard", {
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = GetDashboardSnapshotResponseSchema.parse(await res.json());
    expect(body.hasData).toBe(false);
    expect(body.asOfMonth).toBe("2026-06");
    expect(body.range).toBe("1y");
    expect(body.netWorthHistory).toEqual([]);
    expect(body.accountsSummary).toEqual([]);
    expect(body.pendingCloseMonth).toBeNull();
  });

  it("devuelve 200 con snapshot completo para default (1y), range=6m y range=all, aislado por usuario", async () => {
    // Datos de otro usuario que no deben aparecer en la respuesta HTTP de local-user
    await container.useCases.accounts.create.execute("other-user", {
      name: "Cuenta Ajena",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 9_000_000,
      startMonth: "2025-01",
    });

    // Crear cuenta y vehículo vía HTTP
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Principal",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 1_000_000,
        startMonth: "2025-01",
      }),
    });
    expect(accRes.status).toBe(201);
    const account = AccountDtoSchema.parse(await accRes.json());

    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 2_000_000,
        startMonth: "2025-01",
      }),
    });
    expect(vehRes.status).toBe(201);
    const vehicle = VehicleDtoSchema.parse(await vehRes.json());

    // Flujo de 2026-06 y valoración de 2026-06
    const flowRes = await app.request(
      `/api/monthly-flows/${account.id}/2026-06`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 300_000,
          expenseCents: 100_000,
          adjustmentCents: 0,
        }),
      },
    );
    expect(flowRes.status).toBe(200);

    const valRes = await app.request(`/api/valuations/${vehicle.id}/2026-06`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 2_800_000 }),
    });
    expect(valRes.status).toBe(200);

    // Objetivo de 2026
    const goalRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Patrimonio 40k",
        type: "net_worth_target",
        scope: "global",
        targetCents: 4_000_000,
      }),
    });
    expect(goalRes.status).toBe(201);

    // 1. Default (1y -> 12 meses)
    const res1y = await app.request("/api/dashboard", {
      headers: authHeaders(),
    });
    expect(res1y.status).toBe(200);
    const snap1y = GetDashboardSnapshotResponseSchema.parse(await res1y.json());
    expect(snap1y.hasData).toBe(true);
    expect(snap1y.range).toBe("1y");
    expect(snap1y.asOfMonth).toBe("2026-06");
    expect(snap1y.pendingCloseMonth).toBe("2026-05");
    expect(snap1y.kpis.liquidityCents).toBe(1_200_000);
    expect(snap1y.kpis.portfolioCents).toBe(2_800_000);
    expect(snap1y.kpis.netWorthCents).toBe(4_000_000);
    expect(snap1y.kpis.monthlySavingsCents).toBe(200_000);
    expect(snap1y.kpis.savingsReferenceMonth).toBe("2026-06");
    expect(snap1y.netWorthHistory).toHaveLength(12);
    expect(snap1y.goalsPulse.totalGoalsCount).toBe(1);
    expect(snap1y.goalsPulse.topGoals).toHaveLength(1);
    expect(snap1y.accountsSummary).toHaveLength(1);
    expect(snap1y.accountsSummary[0]?.accountId).toBe(account.id);

    // 2. range=6m -> 6 meses
    const res6m = await app.request("/api/dashboard?range=6m", {
      headers: authHeaders(),
    });
    expect(res6m.status).toBe(200);
    const snap6m = GetDashboardSnapshotResponseSchema.parse(await res6m.json());
    expect(snap6m.range).toBe("6m");
    expect(snap6m.netWorthHistory).toHaveLength(6);

    // 3. range=all -> 18 meses (2025-01 .. 2026-06)
    const resAll = await app.request("/api/dashboard?range=all", {
      headers: authHeaders(),
    });
    expect(resAll.status).toBe(200);
    const snapAll = GetDashboardSnapshotResponseSchema.parse(
      await resAll.json(),
    );
    expect(snapAll.range).toBe("all");
    expect(snapAll.netWorthHistory).toHaveLength(18);
  });
});
