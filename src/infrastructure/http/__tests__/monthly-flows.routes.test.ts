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
  GetMonthlyFlowsHistoryResponseSchema,
  GetMonthlyFlowsResponseSchema,
  UpsertMonthlyFlowResponseSchema,
} from "@/shared/contracts/monthly-flows.contract";

describe("Rutas HTTP /api/monthly-flows (S10)", () => {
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

  it("exige sesión válida en GET/PUT (401) y cabecera CSRF en PUT (403)", async () => {
    const dummyId = "11111111-1111-4111-8111-111111111111";

    const unauthGet = await app.request("/api/monthly-flows?yearMonth=2026-11", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthGet.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthGet.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const unauthHistory = await app.request("/api/monthly-flows/history", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthHistory.status).toBe(401);

    const unauthPut = await app.request(
      `/api/monthly-flows/${dummyId}/2026-11`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          incomeCents: 100_000,
          expenseCents: 50_000,
          adjustmentCents: 0,
        }),
      },
    );
    expect(unauthPut.status).toBe(401);

    const noCsrfPut = await app.request(
      `/api/monthly-flows/${dummyId}/2026-11`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          incomeCents: 100_000,
          expenseCents: 50_000,
          adjustmentCents: 0,
        }),
      },
    );
    expect(noCsrfPut.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPut.json()).code).toBe("FORBIDDEN");
  });

  it("PUT /api/monthly-flows/:accountId/:yearMonth guarda (200) con warnings retroactivos y rechaza payloads inválidos (400) o cuentas ajenas (404)", async () => {
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-09",
      }),
    });
    const acc = AccountDtoSchema.parse(await accRes.json());

    // Guardar 2026-11 con ajuste
    const novPutRes = await app.request(
      `/api/monthly-flows/${acc.id}/2026-11`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 200_000,
          expenseCents: 100_000,
          adjustmentCents: 500,
        }),
      },
    );
    expect(novPutRes.status).toBe(200);
    const novData = UpsertMonthlyFlowResponseSchema.parse(
      await novPutRes.json(),
    );
    expect(novData.row.closingBalanceCents).toBe(200_500);
    expect(novData.warnings).toEqual([]);

    // Edición retroactiva en 2026-10 -> devuelve warning sobre 2026-11
    const octPutRes = await app.request(
      `/api/monthly-flows/${acc.id}/2026-10`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 150_000,
          expenseCents: 50_000,
          adjustmentCents: 0,
        }),
      },
    );
    expect(octPutRes.status).toBe(200);
    const octData = UpsertMonthlyFlowResponseSchema.parse(
      await octPutRes.json(),
    );
    expect(octData.row.closingBalanceCents).toBe(200_000);
    expect(octData.warnings).toHaveLength(1);
    expect(octData.warnings[0]?.code).toBe("LATER_ADJUSTMENTS_AFFECTED");
    expect(octData.warnings[0]?.yearMonth).toBe("2026-11");

    // incomeCents: -50 -> 400 VALIDATION_ERROR sin stack trace
    const negativeRes = await app.request(
      `/api/monthly-flows/${acc.id}/2026-10`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: -50,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      },
    );
    expect(negativeRes.status).toBe(400);
    const negativeRaw = await negativeRes.text();
    expect(negativeRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(negativeRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    // accountId no UUID -> 400 VALIDATION_ERROR
    const badAccountIdRes = await app.request(
      "/api/monthly-flows/not-a-uuid/2026-10",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 100,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      },
    );
    expect(badAccountIdRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badAccountIdRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // yearMonth inválido -> 400 VALIDATION_ERROR
    const badMonthRes = await app.request(
      `/api/monthly-flows/${acc.id}/2026-13`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 100,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      },
    );
    expect(badMonthRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badMonthRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // yearMonth anterior a startMonth -> 400 VALIDATION_ERROR
    const beforeStartRes = await app.request(
      `/api/monthly-flows/${acc.id}/2026-08`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 100,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      },
    );
    expect(beforeStartRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await beforeStartRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Cuenta ajena -> 404 NOT_FOUND
    const otherAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-09",
      },
    );
    const foreignRes = await app.request(
      `/api/monthly-flows/${otherAcc.id}/2026-10`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 100,
          expenseCents: 0,
          adjustmentCents: 0,
        }),
      },
    );
    expect(foreignRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("GET /api/monthly-flows?yearMonth=2026-11 y GET /api/monthly-flows/history?range=6m cumplen sus contratos Zod y validan query params", async () => {
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Principal",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-04",
      }),
    });
    const acc = AccountDtoSchema.parse(await accRes.json());

    // Poblamos 8 meses (2026-04..2026-11) para validar recorte 6m y cascada
    const months = [
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ];
    for (const ym of months) {
      await app.request(`/api/monthly-flows/${acc.id}/${ym}`, {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 200_000,
          expenseCents: 150_000,
          adjustmentCents: 0,
        }),
      });
    }

    const monthlyRes = await app.request(
      "/api/monthly-flows?yearMonth=2026-11",
      {
        headers: authHeaders(),
      },
    );
    expect(monthlyRes.status).toBe(200);
    const monthlyData = GetMonthlyFlowsResponseSchema.parse(
      await monthlyRes.json(),
    );
    expect(monthlyData.yearMonth).toBe("2026-11");
    expect(monthlyData.rows).toHaveLength(1);
    // 100_000 + 7 * 50_000 = 450_000 opening; + 50_000 = 500_000 closing
    expect(monthlyData.rows[0]?.openingBalanceCents).toBe(450_000);
    expect(monthlyData.rows[0]?.closingBalanceCents).toBe(500_000);
    expect(monthlyData.totals.netSavingsCents).toBe(50_000);
    expect(monthlyData.totals.savingsRateRatio).toBe(0.25);

    // Query inválido en GET /api/monthly-flows -> 400
    const missingMonthRes = await app.request("/api/monthly-flows", {
      headers: authHeaders(),
    });
    expect(missingMonthRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await missingMonthRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // GET /api/monthly-flows/history?range=6m -> 6 puntos (2026-06..2026-11)
    const history6mRes = await app.request(
      "/api/monthly-flows/history?range=6m",
      {
        headers: authHeaders(),
      },
    );
    expect(history6mRes.status).toBe(200);
    const history6m = GetMonthlyFlowsHistoryResponseSchema.parse(
      await history6mRes.json(),
    );
    expect(history6m.range).toBe("6m");
    expect(history6m.points.map((p) => p.yearMonth)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);

    // GET /api/monthly-flows/history sin range -> default "1y" (8 puntos, sin ceros previos)
    const historyDefaultRes = await app.request("/api/monthly-flows/history", {
      headers: authHeaders(),
    });
    expect(historyDefaultRes.status).toBe(200);
    const historyDefault = GetMonthlyFlowsHistoryResponseSchema.parse(
      await historyDefaultRes.json(),
    );
    expect(historyDefault.range).toBe("1y");
    expect(historyDefault.points).toHaveLength(8);
    expect(historyDefault.points[0]?.yearMonth).toBe("2026-04");

    // Range inválido -> 400 VALIDATION_ERROR
    const badRangeRes = await app.request(
      "/api/monthly-flows/history?range=3m",
      {
        headers: authHeaders(),
      },
    );
    expect(badRangeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badRangeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });
});
