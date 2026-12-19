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
  CloseEmptyMonthResponseSchema,
  ExecuteMonthlyCloseResponseSchema,
  GetMonthlyCloseDraftResponseSchema,
} from "@/shared/contracts/monthly-close.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/monthly-close (S16)", () => {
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

  it("exige sesión válida (401) y cabecera CSRF X-Cierre-Client (403) en POST /execute y POST /close-empty", async () => {
    const unauthExecute = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ yearMonth: "2026-11", flows: [], valuations: [] }),
    });
    expect(unauthExecute.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthExecute.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const unauthCloseEmpty = await app.request(
      "/api/monthly-close/close-empty",
      {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ yearMonth: "2026-10" }),
      },
    );
    expect(unauthCloseEmpty.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthCloseEmpty.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfExecute = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ yearMonth: "2026-11", flows: [], valuations: [] }),
    });
    expect(noCsrfExecute.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfExecute.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfCloseEmpty = await app.request(
      "/api/monthly-close/close-empty",
      {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ yearMonth: "2026-10" }),
      },
    );
    expect(noCsrfCloseEmpty.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfCloseEmpty.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("POST /execute y POST /close-empty cierran meses de extremo a extremo, vacían skippedMonths y cumplen sus esquemas Zod", async () => {
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 400_000,
        startMonth: "2026-09",
      }),
    });
    const acc = AccountDtoSchema.parse(await accRes.json());

    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "MSCI World",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_000_000,
        startMonth: "2026-09",
        infoUnits: "100",
        infoUnitPriceCents: 10_000,
      }),
    });
    const veh = VehicleDtoSchema.parse(await vehRes.json());

    // 1. Cerrar 2026-09 vía POST /api/monthly-close/execute
    const closeSepRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-09",
        flows: [
          {
            accountId: acc.id,
            incomeCents: 200_000,
            expenseCents: 150_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: veh.id,
            totalValueCents: 1_050_000,
            infoUnits: "100",
            infoUnitPriceCents: 10_500,
          },
        ],
      }),
    });
    expect(closeSepRes.status).toBe(200);
    const closeSep = ExecuteMonthlyCloseResponseSchema.parse(
      await closeSepRes.json(),
    );
    expect(closeSep.yearMonth).toBe("2026-09");
    expect(closeSep.closedAccountsCount).toBe(1);
    expect(closeSep.savedValuationsCount).toBe(1);

    // 2. Verificar que 2026-10 aparece como mes saltado al consultar borrador de 2026-11
    const novDraftBeforeRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      { headers: authHeaders() },
    );
    const novDraftBefore = GetMonthlyCloseDraftResponseSchema.parse(
      await novDraftBeforeRes.json(),
    );
    expect(novDraftBefore.skippedMonths).toEqual(["2026-10"]);

    // 3. Cerrar 2026-10 sin actividad vía POST /api/monthly-close/close-empty
    const closeEmptyRes = await app.request("/api/monthly-close/close-empty", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ yearMonth: "2026-10" }),
    });
    expect(closeEmptyRes.status).toBe(200);
    const closeEmpty = CloseEmptyMonthResponseSchema.parse(
      await closeEmptyRes.json(),
    );
    expect(closeEmpty).toEqual({
      yearMonth: "2026-10",
      closedAccountsCount: 1,
      carriedValuationsCount: 1,
    });

    // 4. Confirmar que skippedMonths ahora es []
    const novDraftAfterEmptyRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      { headers: authHeaders() },
    );
    const novDraftAfterEmpty = GetMonthlyCloseDraftResponseSchema.parse(
      await novDraftAfterEmptyRes.json(),
    );
    expect(novDraftAfterEmpty.skippedMonths).toEqual([]);

    // 5. Ejecutar cierre definitivo de 2026-11 incluso con anomalía +30% (no bloqueante)
    const closeNovRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [
          {
            accountId: acc.id,
            incomeCents: 220_000,
            expenseCents: 170_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [
          {
            vehicleId: veh.id,
            totalValueCents: 1_365_000,
            infoUnits: "100",
            infoUnitPriceCents: 13_650,
          },
        ],
      }),
    });
    expect(closeNovRes.status).toBe(200);
    const closeNov = ExecuteMonthlyCloseResponseSchema.parse(
      await closeNovRes.json(),
    );
    expect(closeNov.closedAccountsCount).toBe(1);
    expect(closeNov.savedValuationsCount).toBe(1);
    expect(closeNov.summary.anomalies).toHaveLength(1);
    expect(closeNov.summary.anomalies[0]?.code).toBe(
      "VEHICLE_VALUATION_ANOMALY",
    );

    const novDraftClosedRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      { headers: authHeaders() },
    );
    const novDraftClosed = GetMonthlyCloseDraftResponseSchema.parse(
      await novDraftClosedRes.json(),
    );
    expect(novDraftClosed.isMonthClosed).toBe(true);
    expect(novDraftClosed.vehicleValuations[0]?.hasExplicitValuation).toBe(
      true,
    );
    expect(novDraftClosed.vehicleValuations[0]?.totalValueCents).toBe(
      1_365_000,
    );
  });

  it("devuelve 400 VALIDATION_ERROR (sin stack) ante payloads inválidos y 404 NOT_FOUND ante cuenta ajena", async () => {
    const badExecuteRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [
          {
            accountId: "not-a-uuid",
            incomeCents: -100,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    });
    expect(badExecuteRes.status).toBe(400);
    const badExecuteRaw = await badExecuteRes.text();
    expect(badExecuteRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badExecuteRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const badEmptyRes = await app.request("/api/monthly-close/close-empty", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ yearMonth: "2026-13" }),
    });
    expect(badEmptyRes.status).toBe(400);
    const badEmptyRaw = await badEmptyRes.text();
    expect(badEmptyRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badEmptyRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const foreignAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-10",
      },
    );

    const foreignExecuteRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [
          {
            accountId: foreignAcc.id,
            incomeCents: 0,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    });
    expect(foreignExecuteRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignExecuteRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const badJsonExecuteRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "not-valid-json",
    });
    expect(badJsonExecuteRes.status).toBe(400);
    const badJsonExecuteRaw = await badJsonExecuteRes.text();
    expect(badJsonExecuteRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badJsonExecuteRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const foreignVeh = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-10",
      },
    );

    const foreignVehExecuteRes = await app.request(
      "/api/monthly-close/execute",
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          yearMonth: "2026-11",
          flows: [],
          valuations: [
            {
              vehicleId: foreignVeh.id,
              totalValueCents: 520_000,
            },
          ],
        }),
      },
    );
    expect(foreignVehExecuteRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignVehExecuteRes.json()).code).toBe(
      "NOT_FOUND",
    );

    // Vehículo archivado -> 409 CONFLICT (Zero-Balance Gate)
    const archivedVehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Archivado HTTP",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 0,
        startMonth: "2026-10",
      }),
    });
    const archivedVeh = VehicleDtoSchema.parse(await archivedVehRes.json());
    await app.request(`/api/vehicles/${archivedVeh.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });

    const archivedExecuteRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [],
        valuations: [
          {
            vehicleId: archivedVeh.id,
            totalValueCents: 100_000,
          },
        ],
      }),
    });
    expect(archivedExecuteRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await archivedExecuteRes.json()).code).toBe(
      "CONFLICT",
    );
  });
});
