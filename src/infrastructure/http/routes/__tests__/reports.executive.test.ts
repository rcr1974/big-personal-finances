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
  ExecutiveReportResponseSchema,
  ReportsMetadataResponseSchema,
} from "@/shared/contracts/reports.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/reports (S55)", () => {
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

  it("aplica guardrails OWASP (401, 403, 400 sin stack, cabeceras seguras y 429 rate limit)", async () => {
    // 401 sin cookie en ambos endpoints
    const unauthMeta = await app.request("/api/reports/metadata", {
      headers: { Host: "127.0.0.1:3456", "X-Cierre-Client": "web" },
    });
    expect(unauthMeta.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthMeta.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const unauthExec = await app.request(
      "/api/reports/executive?fromMonth=2026-01&toMonth=2026-06",
      {
        headers: { Host: "127.0.0.1:3456", "X-Cierre-Client": "web" },
      },
    );
    expect(unauthExec.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthExec.json()).code).toBe(
      "UNAUTHORIZED",
    );

    // 403 sin X-Cierre-Client: web
    const noClientHeader = await app.request("/api/reports/metadata", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(noClientHeader.status).toBe(403);
    expect(ApiErrorSchema.parse(await noClientHeader.json()).code).toBe(
      "FORBIDDEN",
    );

    // 403 con Host inválido (anti DNS rebinding)
    const badHost = await app.request("/api/reports/metadata", {
      headers: authHeaders({ Host: "evil.example:3456" }),
    });
    expect(badHost.status).toBe(403);

    // 400 sin stack trace por rango invertido, formato inválido y mes futuro
    for (const url of [
      "/api/reports/executive?fromMonth=2026-06&toMonth=2026-04",
      "/api/reports/executive?fromMonth=bad&toMonth=2026-06",
      "/api/reports/executive?fromMonth=2026-01&toMonth=2026-07",
      "/api/reports/executive",
    ]) {
      const badRes = await app.request(url, { headers: authHeaders() });
      expect(badRes.status).toBe(400);
      const raw = await badRes.text();
      expect(raw).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // Cabeceras seguras y rate limit bucket "reports"
    const limitedApp = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      container,
      rateLimit: {
        overrides: {
          reports: { maxRequests: 1, windowMs: 60_000 },
        },
      },
    });

    const okRes = await limitedApp.request("/api/reports/metadata", {
      headers: authHeaders(),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("no-store");
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");

    const throttled = await limitedApp.request("/api/reports/metadata", {
      headers: authHeaders(),
    });
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).not.toBeNull();
    expect(ApiErrorSchema.parse(await throttled.json()).code).toBe(
      "TOO_MANY_REQUESTS",
    );
  });

  it("GET /api/reports/metadata devuelve estado vacío, meses cerrados y aislamiento estricto por userId", async () => {
    // Sembrar datos de otro usuario (NO deben aparecer)
    const otherAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "Santander",
        type: "checking",
        initialBalanceCents: 5_000_000,
        startMonth: "2020-01",
      },
    );
    await container.useCases.monthlyClose.execute.execute("other-user", {
      yearMonth: "2026-05",
      flows: [
        {
          accountId: otherAcc.id,
          incomeCents: 100_000,
          expenseCents: 50_000,
          adjustmentCents: 0,
        },
      ],
      valuations: [],
    });

    // 1. Usuario local sin datos
    const emptyRes = await app.request("/api/reports/metadata", {
      headers: authHeaders(),
    });
    expect(emptyRes.status).toBe(200);
    const emptyBody = ReportsMetadataResponseSchema.parse(
      await emptyRes.json(),
    );
    expect(emptyBody).toEqual({
      currentMonth: "2026-06",
      latestClosedMonth: null,
      earliestMonth: null,
      availableYears: [2026],
      hasData: false,
    });

    // 2. Crear cuenta en 2024-03 y cerrar 2026-04 para local-user
    const localAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Local",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 1_000_000,
        startMonth: "2024-03",
      }),
    });
    expect(localAccRes.status).toBe(201);
    const localAcc = AccountDtoSchema.parse(await localAccRes.json());

    const closeRes = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-04",
        flows: [
          {
            accountId: localAcc.id,
            incomeCents: 250_000,
            expenseCents: 100_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    });
    expect(closeRes.status).toBe(200);

    const populatedRes = await app.request("/api/reports/metadata", {
      headers: authHeaders(),
    });
    expect(populatedRes.status).toBe(200);
    const populated = ReportsMetadataResponseSchema.parse(
      await populatedRes.json(),
    );
    expect(populated).toEqual({
      currentMonth: "2026-06",
      latestClosedMonth: "2026-04",
      earliestMonth: "2024-03",
      availableYears: [2026, 2025, 2024],
      hasData: true,
    });
  });

  it("GET /api/reports/executive calcula el dossier completo contra SQLite real con liquidación, archivado y aislamiento userId", async () => {
    // Datos de otro usuario que nunca deben filtrarse
    await container.useCases.accounts.create.execute("other-user", {
      name: "Cuenta Secreta Ajena",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 99_000_000,
      startMonth: "2025-01",
    });

    // 1. Cuentas local-user
    const activeAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Principal",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 1_000_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 1,
      }),
    });
    expect(activeAccRes.status).toBe(201);
    const activeAcc = AccountDtoSchema.parse(await activeAccRes.json());

    const tempAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Temporal",
        institution: "Openbank",
        type: "savings",
        initialBalanceCents: 200_000,
        startMonth: "2026-01",
      }),
    });
    expect(tempAccRes.status).toBe(201);
    const tempAcc = AccountDtoSchema.parse(await tempAccRes.json());

    // 2. Vehículos local-user
    const activeVehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 2_000_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
      }),
    });
    expect(activeVehRes.status).toBe(201);
    const activeVeh = VehicleDtoSchema.parse(await activeVehRes.json());

    const liqVehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "ETF Liquidado",
        type: "etf",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
      }),
    });
    expect(liqVehRes.status).toBe(201);
    const liqVeh = VehicleDtoSchema.parse(await liqVehRes.json());

    // 3. Vaciar Cuenta Temporal en 2026-05 y archivarla (reloj en 2026-06 -> archivedAt en 2026-06, dentro de Q2)
    const transferRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-05-10",
        type: "transfer",
        sourceAccountId: tempAcc.id,
        targetAccountId: activeAcc.id,
        amountCents: 200_000,
      }),
    });
    expect(transferRes.status).toBe(201);

    const archiveAccRes = await app.request(
      `/api/accounts/${tempAcc.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(archiveAccRes.status).toBe(200);

    // 4. Liquidación total del ETF en 2026-05 por 620.000 céntimos (+120.000 resultado registrado)
    const sellRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-05-20",
        type: "sell",
        sourceVehicleId: liqVeh.id,
        targetAccountId: activeAcc.id,
        amountCents: 620_000,
        isFullLiquidation: true,
      }),
    });
    expect(sellRes.status).toBe(201);

    // 5. Valoraciones y cierres en Q2 (2026-03 baseline, 2026-04..2026-06)
    const valMar = await app.request(`/api/valuations/${activeVeh.id}/2026-03`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 2_100_000 }),
    });
    expect(valMar.status).toBe(200);

    const valJun = await app.request(`/api/valuations/${activeVeh.id}/2026-06`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 2_400_000 }),
    });
    expect(valJun.status).toBe(200);

    for (const ym of ["2026-04", "2026-05", "2026-06"]) {
      const flowRes = await app.request(
        `/api/monthly-flows/${activeAcc.id}/${ym}`,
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
    }

    // 6. Objetivo anual 2026
    const goalRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Ahorro 2026",
        type: "annual_savings",
        scope: "global",
        targetCents: 1_200_000,
      }),
    });
    expect(goalRes.status).toBe(201);

    // 7. Consultar dossier Q2 (2026-04..2026-06)
    const execRes = await app.request(
      "/api/reports/executive?fromMonth=2026-04&toMonth=2026-06",
      { headers: authHeaders() },
    );
    expect(execRes.status).toBe(200);

    const report = ExecutiveReportResponseSchema.parse(await execRes.json());
    expect(report.hasData).toBe(true);
    expect(report.period.fromMonth).toBe("2026-04");
    expect(report.period.toMonth).toBe("2026-06");
    expect(report.period.monthsCount).toBe(3);
    expect(report.period.baselineMonth).toBe("2026-03");

    // Liquidez al cierre 2026-06: 1.000k + 200k (transf) + 620k (venta) + 600k (ahorro 3 meses) = 2.420k
    // Cartera al cierre 2026-06: 2.400k (ETF liquidado = 0) -> NW = 4.820k
    expect(report.kpis.liquidityCents).toBe(2_420_000);
    expect(report.kpis.portfolioCents).toBe(2_400_000);
    expect(report.kpis.netWorthCents).toBe(4_820_000);
    // Baseline 2026-03: cuentas 1.000k + 200k = 1.200k; vehículos 2.100k + 500k = 2.600k -> 3.800k
    expect(report.kpis.startNetWorthCents).toBe(3_800_000);
    expect(report.kpis.periodDeltaCents).toBe(1_020_000);
    expect(report.kpis.periodNetSavingsCents).toBe(600_000);

    // Tablas y notas
    expect(report.accounts.rows).toHaveLength(1);
    expect(report.accounts.rows[0]?.accountId).toBe(activeAcc.id);
    expect(report.accounts.archivedInPeriodCount).toBe(1);

    expect(report.vehicles.positions).toHaveLength(1);
    expect(report.vehicles.positions[0]?.vehicle.id).toBe(activeVeh.id);
    expect(report.vehicles.liquidatedInPeriod).toEqual([
      {
        vehicleId: liqVeh.id,
        name: "ETF Liquidado",
        liquidationMonth: "2026-05",
        totalReimbursedCents: 620_000,
        registeredNetResultCents: 120_000,
      },
    ]);

    // Cubos, distribución y objetivos al corte 2026-06
    expect(report.buckets.hasData).toBe(true);
    expect(report.buckets.weightedKidHundredths).not.toBeNull();
    expect(report.distribution.totalPositiveAssetsCents).toBe(4_820_000);
    expect(report.goals.year).toBe(2026);
    expect(report.goals.monthsElapsed).toBe(6);
    expect(report.goals.goals[0]?.currentCents).toBe(600_000);
  });
});
