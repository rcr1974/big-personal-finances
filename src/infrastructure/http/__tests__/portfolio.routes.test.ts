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
  GetPortfolioOverviewResponseSchema,
  GetVehicleDetailResponseSchema,
} from "@/shared/contracts/portfolio.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/portfolio (S13)", () => {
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

  async function createAccountViaHttp(name: string) {
    const res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name,
        institution: "ING",
        type: "checking",
        initialBalanceCents: 500_000,
        startMonth: "2026-09",
      }),
    });
    expect(res.status).toBe(201);
    return AccountDtoSchema.parse(await res.json());
  }

  async function createVehicleViaHttp(params: {
    name: string;
    type?: "fund" | "etf" | "stock" | "pension_plan";
    initialValueCents: number;
    startMonth?: string;
  }) {
    const res = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: params.name,
        type: params.type ?? "fund",
        institution: "MyInvestor",
        initialValueCents: params.initialValueCents,
        startMonth: params.startMonth ?? "2026-09",
      }),
    });
    expect(res.status).toBe(201);
    return VehicleDtoSchema.parse(await res.json());
  }

  it("exige cookie de sesión válida (401) en GET /api/portfolio y GET /api/portfolio/:id", async () => {
    const dummyId = "11111111-1111-4111-8111-111111111111";

    const resOverview = await app.request("/api/portfolio", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(resOverview.status).toBe(401);
    expect(ApiErrorSchema.parse(await resOverview.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const resDetail = await app.request(`/api/portfolio/${dummyId}`, {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(resDetail.status).toBe(401);
    expect(ApiErrorSchema.parse(await resDetail.json()).code).toBe(
      "UNAUTHORIZED",
    );
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace ante parámetros o query inválidos y 404 en vehículo inexistente o ajeno", async () => {
    const badRangeRes = await app.request("/api/portfolio?range=5y", {
      headers: authHeaders(),
    });
    expect(badRangeRes.status).toBe(400);
    const badRangeRaw = await badRangeRes.text();
    expect(badRangeRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badRangeRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const badMonthRes = await app.request("/api/portfolio?asOfMonth=2026-13", {
      headers: authHeaders(),
    });
    expect(badMonthRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badMonthRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const badIdRes = await app.request("/api/portfolio/not-a-uuid", {
      headers: authHeaders(),
    });
    expect(badIdRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badIdRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const missingIdRes = await app.request(
      "/api/portfolio/11111111-1111-4111-8111-111111111111",
      { headers: authHeaders() },
    );
    expect(missingIdRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await missingIdRes.json()).code).toBe(
      "NOT_FOUND",
    );

    // Vehículo perteneciente a otro userId -> 404 NOT_FOUND
    const foreignVehicle = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "ING",
        initialValueCents: 100_000,
        startMonth: "2026-09",
      },
    );
    const foreignRes = await app.request(
      `/api/portfolio/${foreignVehicle.id}`,
      { headers: authHeaders() },
    );
    expect(foreignRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("integra GET /api/portfolio y GET /api/portfolio/:id con buy, switch, venta total archivada y valoraciones en SQLite :memory:", async () => {
    const checking = await createAccountViaHttp("Cuenta Principal");
    const fundA = await createVehicleViaHttp({
      name: "Vanguard Global Stock",
      type: "fund",
      initialValueCents: 100_000,
      startMonth: "2026-09",
    });
    const fundB = await createVehicleViaHttp({
      name: "iShares Core MSCI",
      type: "etf",
      initialValueCents: 50_000,
      startMonth: "2026-09",
    });
    const fundC = await createVehicleViaHttp({
      name: "Fondo Liquidado",
      type: "fund",
      initialValueCents: 40_000,
      startMonth: "2026-09",
    });

    // Compra en A (+50k)
    const buyRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-09-10",
        type: "buy",
        sourceAccountId: checking.id,
        targetVehicleId: fundA.id,
        amountCents: 50_000,
      }),
    });
    expect(buyRes.status).toBe(201);

    // Traspaso A -> B (30k) — neutro en global
    const switchRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-09-15",
        type: "switch",
        sourceVehicleId: fundA.id,
        targetVehicleId: fundB.id,
        amountCents: 30_000,
      }),
    });
    expect(switchRes.status).toBe(201);

    // Valoraciones septiembre
    for (const [vehicleId, totalValueCents] of [
      [fundA.id, 130_000],
      [fundB.id, 85_000],
      [fundC.id, 45_000],
    ] as const) {
      const valRes = await app.request(
        `/api/valuations/${vehicleId}/2026-09`,
        {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ totalValueCents }),
        },
      );
      expect(valRes.status).toBe(200);
    }

    // Venta total y archivado de C en octubre por 50k (+10k realizado)
    clock.setIso("2026-10-18T12:00:00.000Z");
    const sellRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-10-18",
        type: "sell",
        sourceVehicleId: fundC.id,
        targetAccountId: checking.id,
        amountCents: 50_000,
        isFullLiquidation: true,
      }),
    });
    expect(sellRes.status).toBe(201);

    // Valoraciones octubre de A (150k) y B (100k); en noviembre solo valoramos B (100k) -> A arrastra 150k
    await app.request(`/api/valuations/${fundA.id}/2026-10`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 150_000 }),
    });
    await app.request(`/api/valuations/${fundB.id}/2026-10`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 100_000 }),
    });
    await app.request(`/api/valuations/${fundB.id}/2026-11`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 100_000 }),
    });

    clock.setIso("2026-11-20T10:00:00.000Z");

    // 1. GET /api/portfolio (activos)
    const overviewRes = await app.request("/api/portfolio?range=all", {
      headers: authHeaders(),
    });
    expect(overviewRes.status).toBe(200);
    const overview = GetPortfolioOverviewResponseSchema.parse(
      await overviewRes.json(),
    );

    // Global 2026-11:
    // totalValue = A(150k carry-forward) + B(100k) + C(0) = 250_000
    // netContributed = initial(100k+50k+40k) + buy(50k) - sell(50k) = 190_000 (switch 30k neutro!)
    // gainLoss = 250k - 190k = +60_000
    expect(overview.asOfMonth).toBe("2026-11");
    expect(overview.kpis).toEqual({
      totalValueCents: 250_000,
      netContributedCents: 190_000,
      gainLossCents: 60_000,
      gainLossRatio: 60_000 / 190_000,
      hasEstimatedPositions: true,
    });
    expect(overview.positions).toHaveLength(2);
    expect(overview.positions.map((p) => p.vehicle.id)).toEqual([
      fundA.id,
      fundB.id,
    ]);
    expect(overview.positions[0]?.weightRatio).toBeCloseTo(0.6, 10);
    expect(overview.positions[1]?.weightRatio).toBeCloseTo(0.4, 10);

    // 2. GET /api/portfolio?includeArchived=true incluye C al final
    const withArchivedRes = await app.request(
      "/api/portfolio?includeArchived=true",
      { headers: authHeaders() },
    );
    expect(withArchivedRes.status).toBe(200);
    const withArchived = GetPortfolioOverviewResponseSchema.parse(
      await withArchivedRes.json(),
    );
    expect(withArchived.positions.map((p) => p.vehicle.id)).toEqual([
      fundA.id,
      fundB.id,
      fundC.id,
    ]);

    // 3. GET /api/portfolio/:id para Fund A
    const detailARes = await app.request(
      `/api/portfolio/${fundA.id}?range=all`,
      { headers: authHeaders() },
    );
    expect(detailARes.status).toBe(200);
    const detailA = GetVehicleDetailResponseSchema.parse(
      await detailARes.json(),
    );

    expect(detailA.asOfMonth).toBe("2026-11");
    expect(detailA.position).toMatchObject({
      currentValueCents: 150_000,
      netContributedCents: 120_000, // 100k + 50k - 30k
      gainLossCents: 30_000,
      gainLossRatio: 0.25,
      weightRatio: 0.6, // 150k / 250k relativo a toda la cartera
      isEstimated: true,
      lastValuationMonth: "2026-10",
    });
    expect(detailA.vehicleHistory.map((p) => p.yearMonth)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(detailA.vehicleHistory.map((p) => p.monthlyChangeCents)).toEqual([
      null, 20_000, 0,
    ]);
    expect(detailA.valuations.map((v) => v.yearMonth)).toEqual([
      "2026-10",
      "2026-09",
    ]);
    expect(detailA.transactions).toHaveLength(2);
    expect(detailA.transactions[0]?.type).toBe("switch");
    expect(detailA.transactions[1]?.type).toBe("buy");
  });
});
