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
import { EvaluateStressTestResponseSchema } from "@/shared/contracts/stress-test.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

const SYNTHETIC_MONTHLY_BENCHMARK_BPS: readonly number[] = [
  -450, 320, -280, 190, -510, 410, -180, 260, -620, 380, -210, 290,
  -340, 210, -490, 350, -150, 240, -580, 420, -230, 310, -400, 280,
  -260, 190, -330, 270, -120, 220,
];

function buildMonthlySeries(
  startYear: number,
  values: readonly number[],
): Array<{ yearMonth: string; returnBps: number }> {
  return values.map((returnBps, index) => {
    const year = startYear + Math.floor(index / 12);
    const month = (index % 12) + 1;
    const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
    return { yearMonth, returnBps };
  });
}

async function snapshotTableCounts(container: AppContainer, userId: string) {
  const r = container.repositories;
  const [
    accounts,
    monthlyFlows,
    vehicles,
    valuations,
    transactions,
    analysisInstruments,
    instrumentMonthlyReturns,
    stressTestAssumptions,
    stressTestCustomCrises,
  ] = await Promise.all([
    r.accounts.countByUser(userId),
    r.monthlyFlows.countByUser(userId),
    r.vehicles.countByUser(userId),
    r.valuations.countByUser(userId),
    r.transactions.countByUser(userId),
    r.analysisInstruments.countByUser(userId),
    r.instrumentMonthlyReturns.countByUser(userId),
    r.stressTestAssumptions.countByUser(userId),
    r.stressTestCustomCrises.countByUser(userId),
  ]);

  return {
    accounts,
    monthlyFlows,
    vehicles,
    valuations,
    transactions,
    analysisInstruments,
    instrumentMonthlyReturns,
    stressTestAssumptions,
    stressTestCustomCrises,
  };
}

describe("Rutas HTTP POST /api/stress-test/evaluate (S61)", () => {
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

  it("aplica guardrails OWASP (401, 403 CSRF/Host/Origin, 400 sin stack, 404 crisisId y cabeceras seguras)", async () => {
    // 401 sin cookie
    const unauth = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    // 403 sin X-Cierre-Client: web
    const noClientHeader = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    expect(noClientHeader.status).toBe(403);
    expect(ApiErrorSchema.parse(await noClientHeader.json()).code).toBe(
      "FORBIDDEN",
    );

    // 403 con Host inválido (anti DNS rebinding)
    const badHost = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({
        Host: "evil.example:3456",
        "Content-Type": "application/json",
      }),
      body: "{}",
    });
    expect(badHost.status).toBe(403);
    expect(ApiErrorSchema.parse(await badHost.json()).code).toBe("FORBIDDEN");

    // 403 con Origin externo (anti CSRF)
    const badOrigin = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({
        Origin: "https://attacker.example",
        "Content-Type": "application/json",
      }),
      body: "{}",
    });
    expect(badOrigin.status).toBe(403);
    expect(ApiErrorSchema.parse(await badOrigin.json()).code).toBe("FORBIDDEN");

    // 400 sin stack por JSON inválido, shock positivo y gasto <= 0
    for (const badBody of [
      "{invalid-json",
      JSON.stringify({ shockBps: 500 }),
      JSON.stringify({ shockBps: -9500 }),
      JSON.stringify({ customMonthlyExpenseCents: 0 }),
    ]) {
      const badRes = await app.request("/api/stress-test/evaluate", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: badBody,
      });
      expect(badRes.status).toBe(400);
      const raw = await badRes.text();
      expect(raw).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // 404 por crisisId desconocido
    const unknownCrisis = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ crisisId: "crisis_inexistente" }),
    });
    expect(unknownCrisis.status).toBe(404);
    expect(ApiErrorSchema.parse(await unknownCrisis.json()).code).toBe(
      "NOT_FOUND",
    );

    // 200 con cabeceras seguras
    const okRes = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("no-store");
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("acepta body opcional vacío o {} y garantiza aislamiento estricto por userId", async () => {
    // Sembrar patrimonio, supuesto y crisis personalizada para otro usuario
    const otherAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "Santander",
        type: "checking",
        initialBalanceCents: 8_000_000,
        startMonth: "2024-01",
        bucketKey: "safety_liquidity",
      },
    );
    await container.useCases.monthlyClose.execute.execute("other-user", {
      yearMonth: "2026-05",
      flows: [
        {
          accountId: otherAcc.id,
          incomeCents: 400_000,
          expenseCents: 200_000,
          adjustmentCents: 0,
        },
      ],
      valuations: [],
    });
    const otherVeh = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Fondo Ajeno",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 5_000_000,
        startMonth: "2024-01",
        bucketKey: "liquid_growth",
      },
    );
    await container.useCases.stressTest.upsertAssumption.execute(
      "other-user",
      otherVeh.id,
      {
        mode: "manual",
        manualSensitivityBps: 12000,
        manualCrisisShockBps: -4000,
      },
    );
    await container.useCases.stressTest.createCustomCrisis.execute(
      "other-user",
      {
        name: "Crisis Ajena 2011",
        peakMonth: "2011-04",
        troughMonth: "2011-09",
        recoveryMonths: 14,
        msciWorldDrawdownBps: -1800,
        balanced6040DrawdownBps: -900,
        bondEurDrawdownBps: 150,
        cashEurDrawdownBps: 50,
        goldEurDrawdownBps: 1200,
        alternativesDrawdownBps: -1000,
      },
    );

    // Body vacío para local-user (sin datos propios)
    const emptyBodyRes = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(emptyBodyRes.status).toBe(200);
    const parsedEmpty = EvaluateStressTestResponseSchema.parse(
      await emptyBodyRes.json(),
    );
    expect(parsedEmpty.asOfMonth).toBe("2026-06");
    expect(parsedEmpty.hasData).toBe(false);
    expect(parsedEmpty.sensitivity.analyzedPortfolioCents).toBe(0);
    expect(parsedEmpty.episodes).toHaveLength(4);
    expect(parsedEmpty.episodes.every((ep) => ep.isSystem)).toBe(true);
    expect(parsedEmpty.proxyCatalog).toHaveLength(6);

    // Body {} explícito produce el mismo resultado
    const jsonEmptyRes = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(jsonEmptyRes.status).toBe(200);
    expect(
      EvaluateStressTestResponseSchema.parse(await jsonEmptyRes.json()),
    ).toEqual(parsedEmpty);
  });

  it("evalúa cartera real (dato real vs proxy, colchón, overrides) sin mutar ninguna tabla en SQLite", async () => {
    // 1. Cuenta de liquidez + 2 meses cerrados con gasto 200.000 céntimos/mes
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Colchón",
        institution: "ING",
        type: "checking",
        initialBalanceCents: 1_000_000,
        startMonth: "2024-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 1,
      }),
    });
    expect(accRes.status).toBe(201);
    const account = AccountDtoSchema.parse(await accRes.json());

    for (const ym of ["2026-04", "2026-05"]) {
      const closeRes = await app.request("/api/monthly-close/execute", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          yearMonth: ym,
          flows: [
            {
              accountId: account.id,
              incomeCents: 200_000,
              expenseCents: 200_000,
              adjustmentCents: 0,
            },
          ],
          valuations: [],
        }),
      });
      expect(closeRes.status).toBe(200);
    }

    // 2. Vehículo vinculado a serie mensual real + vehículo sin instrumento (proxy)
    const equityRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global Stock",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 2_000_000,
        startMonth: "2022-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 5,
      }),
    });
    expect(equityRes.status).toBe(201);
    const equityVehicle = VehicleDtoSchema.parse(await equityRes.json());

    const bondRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "ETF Renta Fija EUR",
        type: "etf",
        institution: "Trade Republic",
        initialValueCents: 1_000_000,
        startMonth: "2024-01",
        bucketKey: "defensive_income",
        kidRiskLevel: 2,
      }),
    });
    expect(bondRes.status).toBe(201);
    const bondVehicle = VehicleDtoSchema.parse(await bondRes.json());

    // 2b. Transacción real (buy 200k desde cuenta -> efectivo 800k) y valoración real (2.500k sustituye inicial 2.000k)
    const txRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-05-10",
        type: "buy",
        sourceAccountId: account.id,
        targetVehicleId: equityVehicle.id,
        amountCents: 200_000,
      }),
    });
    expect(txRes.status).toBe(201);

    const valRes = await app.request(
      `/api/valuations/${equityVehicle.id}/2026-05`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ totalValueCents: 2_500_000 }),
      },
    );
    expect(valRes.status).toBe(200);

    // 3. Sembrar benchmark MSCI World EUR del usuario + instrumento vinculado con 30 meses
    const benchmark =
      await container.useCases.instruments.ensureDefaultBenchmark.execute(
        "local-user",
      );
    const benchmarkEntries = buildMonthlySeries(
      2022,
      SYNTHETIC_MONTHLY_BENCHMARK_BPS,
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      "local-user",
      benchmark.id,
      { entries: benchmarkEntries, deletions: [] },
    );

    const linkedInstrument =
      await container.useCases.instruments.create.execute("local-user", {
        name: "Vanguard Global Stock EUR",
        type: "fund",
        linkedVehicleId: equityVehicle.id,
      });
    const fundEntries = buildMonthlySeries(
      2022,
      SYNTHETIC_MONTHLY_BENCHMARK_BPS.map((bps) => Math.round(bps * 1.1)),
    );
    await container.useCases.instruments.upsertMonthlyReturns.execute(
      "local-user",
      linkedInstrument.id,
      { entries: fundEntries, deletions: [] },
    );

    // 4. Capturar foto de conteos en SQLite antes de evaluar
    const beforeCounts = await snapshotTableCounts(container, "local-user");

    // 5. Evaluar escenario personalizado (-30%, crisis 2022, gasto mensual 250.000 céntimos)
    const evalRes = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        shockBps: -3000,
        crisisId: "inflation_rates_2022",
        customMonthlyExpenseCents: 250_000,
      }),
    });
    expect(evalRes.status).toBe(200);

    const result = EvaluateStressTestResponseSchema.parse(await evalRes.json());
    expect(result.asOfMonth).toBe("2026-06");
    expect(result.hasData).toBe(true);
    expect(result.benchmarkSeriesSource).toBe("user_monthly_series");

    // Patrimonio analizado: 800k efectivo (1.000k - buy 200k) + 2.500k RV (valoración 2026-05) + 1.000k RF = 4.300k
    expect(result.sensitivity.shockBps).toBe(-3000);
    expect(result.sensitivity.analyzedPortfolioCents).toBe(4_300_000);
    expect(result.sensitivity.cashAccountsTotalCents).toBe(800_000);

    const equityImpact = result.sensitivity.vehicles.find(
      (v) => v.vehicleId === equityVehicle.id,
    );
    const bondImpact = result.sensitivity.vehicles.find(
      (v) => v.vehicleId === bondVehicle.id,
    );
    expect(equityImpact?.currentValueCents).toBe(2_500_000);
    expect(equityImpact?.resolvedSource).toBe("real_data");
    expect(equityImpact?.diagnostics.commonMonthsCount).toBe(30);
    expect(bondImpact?.resolvedSource).toBe("category_proxy");
    expect(bondImpact?.effectiveProxyKey).toBe("bond_eur_aggregate");

    // Replay de crisis 2022: fondo con serie 2022-01..2022-09 completa usa real_data
    expect(result.crisisReplay.activeEpisode.id).toBe("inflation_rates_2022");
    const crisisEquity = result.crisisReplay.vehicles.find(
      (v) => v.vehicleId === equityVehicle.id,
    );
    expect(crisisEquity?.resolvedSource).toBe("real_data");

    // Colchón: 800.000 / 250.000 = 3,2 meses (32 décimas); media real cerrada = 200.000
    expect(result.runway.safetyBucketCents).toBe(800_000);
    expect(result.runway.averageClosedMonthlyExpenseCents).toBe(200_000);
    expect(result.runway.closedMonthsSampleCount).toBe(2);
    expect(result.runway.effectiveMonthlyExpenseCents).toBe(250_000);
    expect(result.runway.isCustomMonthlyExpense).toBe(true);
    expect(result.runway.runwayMonthsTenths).toBe(32);

    // 6. Segunda evaluación con defaults y comprobación estricta de cero escrituras en SQLite
    const defaultRes = await app.request("/api/stress-test/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(defaultRes.status).toBe(200);
    const defaultResult = EvaluateStressTestResponseSchema.parse(
      await defaultRes.json(),
    );
    expect(defaultResult.runway.isCustomMonthlyExpense).toBe(false);
    expect(defaultResult.runway.runwayMonthsTenths).toBe(40);

    const afterCounts = await snapshotTableCounts(container, "local-user");
    expect(afterCounts).toEqual(beforeCounts);
  });
});
