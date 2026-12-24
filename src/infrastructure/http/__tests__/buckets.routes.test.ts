import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import {
  AccountDtoSchema,
  ListAccountsResponseSchema,
} from "@/shared/contracts/accounts.contract";
import {
  BucketsOverviewResponseSchema,
  BulkAssignBucketsResponseSchema,
  UpdateBucketTargetsResponseSchema,
} from "@/shared/contracts/buckets.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  ListVehiclesResponseSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

const VALID_TARGETS_PAYLOAD = {
  targets: [
    { bucketKey: "safety_liquidity", targetBps: 1500, toleranceBps: 500 },
    { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
    { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
    { bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500 },
  ],
};

describe("Rutas HTTP /api/buckets (S38)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-04-01T10:00:00.000Z");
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

  it("exige cookie de sesión (401) y cabeceras CSRF (403) en PUT /api/buckets/targets y PATCH /api/buckets/assignments", async () => {
    const unauthTargets = await app.request("/api/buckets/targets", {
      method: "PUT",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(VALID_TARGETS_PAYLOAD),
    });
    expect(unauthTargets.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthTargets.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfAssign = await app.request("/api/buckets/assignments", {
      method: "PATCH",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        assignments: [
          {
            assetKind: "account",
            id: "11111111-1111-4111-8111-111111111111",
            kidRiskLevel: 0,
          },
        ],
      }),
    });
    expect(noCsrfAssign.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfAssign.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("PUT /api/buckets/targets guarda los 4 objetivos (200) y rechaza suma != 10000 o JSON malformado (400)", async () => {
    const okRes = await app.request("/api/buckets/targets", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(VALID_TARGETS_PAYLOAD),
    });
    expect(okRes.status).toBe(200);
    const okBody = UpdateBucketTargetsResponseSchema.parse(await okRes.json());
    expect(okBody.targets).toHaveLength(4);
    expect(okBody.targets[0]?.updatedAt).toBe("2026-04-01T10:00:00.000Z");

    const invalidSumRes = await app.request("/api/buckets/targets", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        targets: [
          { bucketKey: "safety_liquidity", targetBps: 2000, toleranceBps: 500 },
          { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
          { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
          {
            bucketKey: "alternatives_illiquid",
            targetBps: 1000,
            toleranceBps: 500,
          },
        ],
      }),
    });
    expect(invalidSumRes.status).toBe(400);
    const rawInvalid = await invalidSumRes.text();
    expect(rawInvalid).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(rawInvalid)).code).toBe(
      "VALIDATION_ERROR",
    );

    const malformedRes = await app.request("/api/buckets/targets", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{bad-json",
    });
    expect(malformedRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await malformedRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("PATCH /api/buckets/assignments actualiza lote (200), valida payload (400) y hace rollback ante 404", async () => {
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Ahorro",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      }),
    });
    const acc = AccountDtoSchema.parse(await accRes.json());

    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 300_000,
        startMonth: "2026-01",
      }),
    });
    const veh = VehicleDtoSchema.parse(await vehRes.json());

    // Rollback 404 antes de asignar de verdad
    const rollbackRes = await app.request("/api/buckets/assignments", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        assignments: [
          {
            assetKind: "account",
            id: acc.id,
            bucketKey: "safety_liquidity",
            kidRiskLevel: 0,
          },
          {
            assetKind: "vehicle",
            id: "00000000-0000-4000-8000-000000000000",
            bucketKey: "liquid_growth",
            kidRiskLevel: 4,
          },
        ],
      }),
    });
    expect(rollbackRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await rollbackRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const accAfterRollback = ListAccountsResponseSchema.parse(
      await (
        await app.request("/api/accounts", { headers: authHeaders() })
      ).json(),
    );
    expect(accAfterRollback.accounts[0]?.bucketKey).toBeNull();
    expect(accAfterRollback.accounts[0]?.kidRiskLevel).toBeNull();

    // Validación 400 (KID fuera de rango)
    const badKidRes = await app.request("/api/buckets/assignments", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        assignments: [{ assetKind: "vehicle", id: veh.id, kidRiskLevel: 8 }],
      }),
    });
    expect(badKidRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badKidRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Asignación masiva feliz
    const okRes = await app.request("/api/buckets/assignments", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        assignments: [
          {
            assetKind: "account",
            id: acc.id,
            bucketKey: "safety_liquidity",
            kidRiskLevel: 0,
          },
          {
            assetKind: "vehicle",
            id: veh.id,
            bucketKey: "liquid_growth",
            kidRiskLevel: 4,
          },
        ],
      }),
    });
    expect(okRes.status).toBe(200);
    expect(BulkAssignBucketsResponseSchema.parse(await okRes.json())).toEqual({
      updatedAccountsCount: 1,
      updatedVehiclesCount: 1,
    });

    const accountsAfter = ListAccountsResponseSchema.parse(
      await (
        await app.request("/api/accounts", { headers: authHeaders() })
      ).json(),
    );
    expect(accountsAfter.accounts[0]?.bucketKey).toBe("safety_liquidity");
    expect(accountsAfter.accounts[0]?.kidRiskLevel).toBe(0);

    const vehiclesAfter = ListVehiclesResponseSchema.parse(
      await (
        await app.request("/api/vehicles", { headers: authHeaders() })
      ).json(),
    );
    expect(vehiclesAfter.vehicles[0]?.bucketKey).toBe("liquid_growth");
    expect(vehiclesAfter.vehicles[0]?.kidRiskLevel).toBe(4);
  });

  it("GET /api/buckets exige sesión (401), devuelve estado vacío con defaults y refleja activos/objetivos reales (200)", async () => {
    const unauthRes = await app.request("/api/buckets", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthRes.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthRes.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const emptyRes = await app.request("/api/buckets", {
      method: "GET",
      headers: authHeaders(),
    });
    expect(emptyRes.status).toBe(200);
    const emptyBody = BucketsOverviewResponseSchema.parse(
      await emptyRes.json(),
    );
    expect(emptyBody.hasData).toBe(false);
    expect(emptyBody.hasCustomTargets).toBe(false);
    expect(emptyBody.buckets.map((b) => b.targetBps)).toEqual([
      1500, 3500, 4000, 1000,
    ]);

    // Crear cuenta y vehículo con bucketKey y kidRiskLevel
    await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Liquidez",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 300_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 0,
      }),
    });
    await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "ETF Global",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 700_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
      }),
    });

    const populatedRes = await app.request("/api/buckets", {
      method: "GET",
      headers: authHeaders(),
    });
    expect(populatedRes.status).toBe(200);
    const populated = BucketsOverviewResponseSchema.parse(
      await populatedRes.json(),
    );
    expect(populated.hasData).toBe(true);
    expect(populated.kpis.totalPositiveAssetsCents).toBe(1_000_000);
    expect(populated.buckets[0]?.actualBps).toBe(3000);
    expect(populated.buckets[2]?.actualBps).toBe(7000);
    expect(populated.kpis.weightedKidHundredths).toBe(280);
  });
});
