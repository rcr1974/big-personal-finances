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
import { TransactionDtoSchema } from "@/shared/contracts/transactions.contract";
import {
  ListVehiclesResponseSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

describe("Ruta HTTP POST /api/transactions (S07)", () => {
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

  it("exige sesión válida (401) y cabecera CSRF en POST /api/transactions (403)", async () => {
    const unauth = await app.request("/api/transactions", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    const noCsrf = await app.request("/api/transactions", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(noCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");
  });

  it("POST /api/transactions registra transferencia (201) y Venta Total atómica (201) cumpliendo TransactionDtoSchema", async () => {
    const acc1Res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Corriente",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-01",
      }),
    });
    const acc1 = AccountDtoSchema.parse(await acc1Res.json());

    const acc2Res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Ahorro",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 50_000,
        startMonth: "2026-01",
      }),
    });
    const acc2 = AccountDtoSchema.parse(await acc2Res.json());

    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard MSCI World",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
        infoUnits: "50",
        infoUnitPriceCents: 10_000,
      }),
    });
    const veh = VehicleDtoSchema.parse(await vehRes.json());

    const transferRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-10",
        type: "transfer",
        sourceAccountId: acc1.id,
        targetAccountId: acc2.id,
        amountCents: 75_000,
        notes: "Traspaso a ahorro",
      }),
    });
    expect(transferRes.status).toBe(201);
    const transferDto = TransactionDtoSchema.parse(await transferRes.json());
    expect(transferDto.yearMonth).toBe("2026-11");
    expect(transferDto.sourceAccountName).toBe("Cuenta Corriente");
    expect(transferDto.targetAccountName).toBe("Cuenta Ahorro");

    const liquidationRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "sell",
        sourceVehicleId: veh.id,
        targetAccountId: acc2.id,
        amountCents: 500_000,
        isFullLiquidation: true,
      }),
    });
    expect(liquidationRes.status).toBe(201);
    const liquidationDto = TransactionDtoSchema.parse(
      await liquidationRes.json(),
    );
    expect(liquidationDto.isFullLiquidation).toBe(true);
    expect(liquidationDto.sourceVehicleName).toBe("Vanguard MSCI World");
    expect(liquidationDto.targetAccountName).toBe("Cuenta Ahorro");

    // Verificar estado final vía GET /api/vehicles?includeArchived=true
    const vehiclesRes = await app.request(
      "/api/vehicles?includeArchived=true",
      { headers: authHeaders() },
    );
    const vehiclesJson = ListVehiclesResponseSchema.parse(
      await vehiclesRes.json(),
    );
    const archivedVeh = vehiclesJson.vehicles.find((v) => v.id === veh.id);
    expect(archivedVeh?.archivedAt).toBe("2026-11-15T10:00:00.000Z");
    expect(archivedVeh?.currentValueCents).toBe(0);
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace en matriz inválida, importe <= 0 o fecha inexistente", async () => {
    const sameAccountRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "11111111-1111-4111-8111-111111111111",
        amountCents: 10_000,
      }),
    });
    expect(sameAccountRes.status).toBe(400);
    const raw = await sameAccountRes.text();
    expect(raw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe("VALIDATION_ERROR");

    const badDateRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-02-30",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "22222222-2222-4222-8222-222222222222",
        amountCents: 10_000,
      }),
    });
    expect(badDateRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badDateRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const zeroAmountRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "22222222-2222-4222-8222-222222222222",
        amountCents: 0,
      }),
    });
    expect(zeroAmountRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await zeroAmountRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("devuelve 404 NOT_FOUND en entidad ajena/inexistente y 409 CONFLICT en entidad archivada", async () => {
    const activeAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Activa",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      }),
    });
    const activeAcc = AccountDtoSchema.parse(await activeAccRes.json());

    const otherUserAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );

    const notFoundRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: activeAcc.id,
        targetAccountId: otherUserAcc.id,
        amountCents: 10_000,
      }),
    });
    expect(notFoundRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const archivedAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Archivada",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    const archivedAcc = AccountDtoSchema.parse(await archivedAccRes.json());
    await app.request(`/api/accounts/${archivedAcc.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });

    const conflictRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: activeAcc.id,
        targetAccountId: archivedAcc.id,
        amountCents: 10_000,
      }),
    });
    expect(conflictRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await conflictRes.json()).code).toBe(
      "CONFLICT",
    );
  });
});
