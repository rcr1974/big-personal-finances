import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { createRetirementScenario } from "@/domain/entities/RetirementScenario";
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
  ConvertRetirementPensionResponseSchema,
  EvaluateRetirementResponseSchema,
  GetRetirementDefaultsResponseSchema,
  ListRetirementScenariosResponseSchema,
  MAX_RETIREMENT_SCENARIOS,
  RetirementScenarioDtoSchema,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

const VALID_SCENARIO_A: RetirementScenarioParamsDto = {
  name: "Retiro 58 con convenio",
  isDefault: true,
  currentAge: 45,
  targetRetirementAge: 58,
  horizonAge: 92,
  initialLiquidCapitalCents: null,
  includeIlliquidAssets: false,
  monthlyContributionCents: 150_000,
  monthlyRetirementExpenseCents: 240_000,
  publicPensionMonthlyNetCents: 185_000,
  publicPensionStartAge: 65,
  marketProfile: "base",
  customRealReturnBps: null,
  withdrawalTaxRateBps: 1900,
  referenceInflationBps: 200,
  events: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Convenio Especial SS",
      kind: "expense",
      frequency: "monthly",
      templateKey: "ss_special_agreement",
      amountCents: 75_000,
      startAge: 58,
      endAge: 65,
      isInflationIndexed: true,
    },
  ],
};

const VALID_SCENARIO_B: RetirementScenarioParamsDto = {
  ...VALID_SCENARIO_A,
  name: "Retiro 60 prudente",
  isDefault: false,
  targetRetirementAge: 60,
  marketProfile: "prudent",
  events: [],
};

async function snapshotCounts(container: AppContainer, userId: string) {
  const r = container.repositories;
  const [
    accounts,
    monthlyFlows,
    vehicles,
    valuations,
    transactions,
    retirementScenarios,
  ] = await Promise.all([
    r.accounts.countByUser(userId),
    r.monthlyFlows.countByUser(userId),
    r.vehicles.countByUser(userId),
    r.valuations.countByUser(userId),
    r.transactions.countByUser(userId),
    r.retirementScenarios.countByUser(userId),
  ]);
  return {
    accounts,
    monthlyFlows,
    vehicles,
    valuations,
    transactions,
    retirementScenarios,
  };
}

describe("Rutas HTTP /api/retirement/* (S72)", () => {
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

  async function seedPatrimonyAndFlows() {
    const accountRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Liquidez",
        type: "checking",
        institution: "ING",
        initialBalanceCents: 6_000_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
      }),
    });
    expect(accountRes.status).toBe(201);
    const account = AccountDtoSchema.parse(await accountRes.json());

    for (const [ym, income, expense, isClosed] of [
      ["2026-04", 420_000, 220_000, true],
      ["2026-05", 440_000, 240_000, true],
      ["2026-06", 500_000, 100_000, false],
    ] as const) {
      await container.repositories.monthlyFlows.upsert(
        "local-user",
        createMonthlyFlow({
          id: crypto.randomUUID(),
          userId: "local-user",
          accountId: account.id,
          yearMonth: ym,
          incomeCents: income,
          expenseCents: expense,
          adjustmentCents: 0,
          isClosed,
          nowIso: clock.nowIso(),
        }),
      );
    }

    const fundRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Indexado Global",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 12_000_000,
        startMonth: "2025-01",
        bucketKey: "liquid_growth",
      }),
    });
    expect(fundRes.status).toBe(201);
    const fund = VehicleDtoSchema.parse(await fundRes.json());

    const valRes = await app.request(`/api/valuations/${fund.id}/2026-05`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        totalValueCents: 18_000_000,
      }),
    });
    expect(valRes.status).toBe(200);

    const illiquidRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fondo Inmobiliario Ilíquido",
        type: "fund",
        institution: "Propio",
        initialValueCents: 15_000_000,
        startMonth: "2025-01",
        bucketKey: "alternatives_illiquid",
      }),
    });
    expect(illiquidRes.status).toBe(201);
  }

  it("aplica guardrails OWASP (401, 403 CSRF/Origin, 400 sin stack y Cache-Control no-store)", async () => {
    const randomId = crypto.randomUUID();

    // 401 sin cookie en todos los endpoints
    for (const [method, url] of [
      ["GET", "/api/retirement/defaults"],
      ["POST", "/api/retirement/evaluate"],
      ["POST", "/api/retirement/convert-pension"],
      ["GET", "/api/retirement/scenarios"],
      ["POST", "/api/retirement/scenarios"],
      ["PATCH", `/api/retirement/scenarios/${randomId}`],
      ["DELETE", `/api/retirement/scenarios/${randomId}`],
    ] as const) {
      const res = await app.request(url, {
        method,
        headers: {
          Host: "127.0.0.1:3456",
          Origin: "http://127.0.0.1:3456",
          "X-Cierre-Client": "web",
        },
      });
      expect(res.status).toBe(401);
    }

    // 403 sin X-Cierre-Client: web
    const missingClientHeader = await app.request("/api/retirement/evaluate", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ scenarioA: VALID_SCENARIO_A }),
    });
    expect(missingClientHeader.status).toBe(403);

    // 403 con Origin externo
    const evilOrigin = await app.request("/api/retirement/scenarios", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "https://evil.example",
        "X-Cierre-Client": "web",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(VALID_SCENARIO_A),
    });
    expect(evilOrigin.status).toBe(403);

    // 400 JSON malformado + sin stack
    const badJson = await app.request("/api/retirement/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{bad-json",
    });
    expect(badJson.status).toBe(400);
    const badJsonBody = ApiErrorSchema.parse(await badJson.json());
    expect(JSON.stringify(badJsonBody)).not.toContain("stack");

    // 400 UUID inválido
    const badUuid = await app.request("/api/retirement/scenarios/not-a-uuid", {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(badUuid.status).toBe(400);

    // 400 Zod inválido (perfil custom sin customRealReturnBps)
    const badScenario = await app.request("/api/retirement/scenarios", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...VALID_SCENARIO_A,
        marketProfile: "custom",
        customRealReturnBps: null,
      }),
    });
    expect(badScenario.status).toBe(400);
    ApiErrorSchema.parse(await badScenario.json());

    // Cabeceras seguras y Cache-Control: no-store
    const okRes = await app.request("/api/retirement/defaults", {
      method: "GET",
      headers: authHeaders(),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("no-store");
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("GET /defaults precarga patrimonio líquido, Cubo 1, ilíquidos Cubo 4 y medias de meses cerrados", async () => {
    await seedPatrimonyAndFlows();

    const res = await app.request("/api/retirement/defaults", {
      method: "GET",
      headers: authHeaders(),
    });
    expect(res.status).toBe(200);
    const defaults = GetRetirementDefaultsResponseSchema.parse(
      await res.json(),
    );

    // Cuenta: 6M + 200k (abr) + 200k (may) + 400k (jun abierto) = 6.800.000 céntimos
    expect(defaults.asOfMonth).toBe("2026-06");
    expect(defaults.safetyBucketCents).toBe(6_800_000);
    // Patrimonio líquido = 6.8M (cuenta) + 18M (fondo Cubo 3) = 24.8M (excluye 15M Cubo 4)
    expect(defaults.initialLiquidCapitalCents).toBe(24_800_000);
    // Coste base líquido = 6.8M (efectivo) + 12M (aportado fondo) = 18.8M
    expect(defaults.initialLiquidCostBasisCents).toBe(18_800_000);
    expect(defaults.illiquidAssetsCents).toBe(15_000_000);
    // Solo abr y may cerrados (jun abierto excluido)
    expect(defaults.closedMonthsSampleCount).toBe(2);
    expect(defaults.averageClosedMonthlyIncomeCents).toBe(430_000);
    expect(defaults.averageClosedMonthlyExpenseCents).toBe(230_000);
    expect(defaults.averageClosedMonthlySavingsCents).toBe(200_000);
    expect(defaults.returnSource).toBe("buckets_weighted");
    expect(defaults.suggestedScenario.monthlyRetirementExpenseCents).toBe(
      230_000,
    );
  });

  it("POST /evaluate y POST /convert-pension son estrictamente solo lectura y ejecutan A vs B + Monte Carlo determinista", async () => {
    await seedPatrimonyAndFlows();
    const countsBefore = await snapshotCounts(container, "local-user");

    // Evaluación simple sin estrés
    const evalSimple = await app.request("/api/retirement/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ scenarioA: VALID_SCENARIO_A }),
    });
    expect(evalSimple.status).toBe(200);
    const simpleDto = EvaluateRetirementResponseSchema.parse(
      await evalSimple.json(),
    );
    expect(simpleDto.projectionA.stressTest).toBeNull();
    expect(simpleDto.projectionB).toBeNull();
    expect(simpleDto.comparisonDelta).toBeNull();

    // Evaluación A vs B con Monte Carlo determinista
    const evalPayload = {
      scenarioA: VALID_SCENARIO_A,
      scenarioB: VALID_SCENARIO_B,
      includeStressTest: true,
      stressSeed: 20260419,
    };
    const evalFull1 = await app.request("/api/retirement/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(evalPayload),
    });
    const evalFull2 = await app.request("/api/retirement/evaluate", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(evalPayload),
    });
    expect(evalFull1.status).toBe(200);
    expect(evalFull2.status).toBe(200);
    const fullDto1 = EvaluateRetirementResponseSchema.parse(
      await evalFull1.json(),
    );
    const fullDto2 = EvaluateRetirementResponseSchema.parse(
      await evalFull2.json(),
    );

    expect(fullDto1).toEqual(fullDto2);
    expect(fullDto1.projectionA.stressTest).not.toBeNull();
    expect(fullDto1.projectionB).not.toBeNull();
    expect(fullDto1.projectionB?.stressTest).not.toBeNull();
    expect(fullDto1.comparisonDelta).not.toBeNull();
    expect(
      fullDto1.projectionA.diagnostic.withdrawalAndStress.survivalProbabilityBps,
    ).toBe(fullDto1.projectionA.stressTest?.survivalProbabilityBps);
    expect(
      fullDto1.projectionA.diagnostic.withdrawalAndStress.stressStatus,
    ).not.toBeNull();

    // Conversor pensión 14 -> 12
    const convertRes = await app.request("/api/retirement/convert-pension", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        grossMonthly14PaymentsCents: 195_000,
        estimatedIrpfBps: 1400,
      }),
    });
    expect(convertRes.status).toBe(200);
    const converted = ConvertRetirementPensionResponseSchema.parse(
      await convertRes.json(),
    );
    expect(converted).toEqual({
      grossAnnualCents: 2_730_000,
      netAnnualCents: 2_347_800,
      netMonthly12PaymentsCents: 195_650,
    });

    // Verificación estricta de cero escrituras en SQLite
    const countsAfter = await snapshotCounts(container, "local-user");
    expect(countsAfter).toEqual(countsBefore);
  });

  it("CRUD /scenarios gestiona isDefault atómicamente, aislamiento userId, 404 y límite de 20 escenarios", async () => {
    // Crear escenario 1 (isDefault: true)
    const create1 = await app.request("/api/retirement/scenarios", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...VALID_SCENARIO_A,
        marketProfile: "custom",
        customRealReturnBps: 420,
        initialLiquidCapitalCents: 22_000_000,
      }),
    });
    expect(create1.status).toBe(201);
    const s1 = RetirementScenarioDtoSchema.parse(await create1.json());

    // Crear escenario 2 (isDefault: true → debe desmarcar s1 atómicamente)
    clock.setIso("2026-06-15T10:01:00.000Z");
    const create2 = await app.request("/api/retirement/scenarios", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...VALID_SCENARIO_B, isDefault: true }),
    });
    expect(create2.status).toBe(201);
    const s2 = RetirementScenarioDtoSchema.parse(await create2.json());

    // Sembrar escenario ajeno ("other-user") para validar aislamiento
    const foreignScenario = createRetirementScenario({
      ...VALID_SCENARIO_B,
      id: crypto.randomUUID(),
      userId: "other-user",
      name: "Escenario ajeno",
      nowIso: clock.nowIso(),
    });
    await container.repositories.retirementScenarios.save(
      "other-user",
      foreignScenario,
    );

    // GET /scenarios solo devuelve los del usuario local, con isDefault primero
    const listRes = await app.request("/api/retirement/scenarios", {
      method: "GET",
      headers: authHeaders(),
    });
    expect(listRes.status).toBe(200);
    const list = ListRetirementScenariosResponseSchema.parse(
      await listRes.json(),
    );
    expect(list.scenarios).toHaveLength(2);
    expect(list.scenarios[0]?.id).toBe(s2.id);
    expect(list.scenarios[0]?.isDefault).toBe(true);
    expect(list.scenarios[1]?.id).toBe(s1.id);
    expect(list.scenarios[1]?.isDefault).toBe(false);

    // PATCH s1: cambiar custom -> base sin enviar customRealReturnBps, limpiar capital a null y marcar isDefault
    clock.setIso("2026-06-15T10:02:00.000Z");
    const patchRes = await app.request(`/api/retirement/scenarios/${s1.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Retiro 58 actualizado",
        marketProfile: "base",
        initialLiquidCapitalCents: null,
        isDefault: true,
      }),
    });
    expect(patchRes.status).toBe(200);
    const updatedS1 = RetirementScenarioDtoSchema.parse(await patchRes.json());
    expect(updatedS1.name).toBe("Retiro 58 actualizado");
    expect(updatedS1.marketProfile).toBe("base");
    expect(updatedS1.customRealReturnBps).toBeNull();
    expect(updatedS1.initialLiquidCapitalCents).toBeNull();
    expect(updatedS1.isDefault).toBe(true);

    // Aislamiento: PATCH/DELETE sobre escenario de other-user -> 404
    const foreignPatch = await app.request(
      `/api/retirement/scenarios/${foreignScenario.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: "Hack" }),
      },
    );
    expect(foreignPatch.status).toBe(404);

    const foreignDelete = await app.request(
      `/api/retirement/scenarios/${foreignScenario.id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(foreignDelete.status).toBe(404);

    // DELETE s2 -> 204 y luego 404 al repetir
    const delRes = await app.request(`/api/retirement/scenarios/${s2.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(delRes.status).toBe(204);
    const delAgain = await app.request(`/api/retirement/scenarios/${s2.id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    expect(delAgain.status).toBe(404);

    // Límite máximo de 20 escenarios (ya tenemos 1: s1 → creamos 19 más, el 21.º falla con 400)
    for (let i = 2; i <= MAX_RETIREMENT_SCENARIOS; i += 1) {
      const created = await app.request("/api/retirement/scenarios", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          ...VALID_SCENARIO_B,
          name: `Escenario ${i}`,
          isDefault: false,
        }),
      });
      expect(created.status).toBe(201);
    }

    const overflow = await app.request("/api/retirement/scenarios", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...VALID_SCENARIO_B,
        name: "Escenario 21",
        isDefault: false,
      }),
    });
    expect(overflow.status).toBe(400);
    const overflowErr = ApiErrorSchema.parse(await overflow.json());
    expect(overflowErr.code).toBe("VALIDATION_ERROR");
  });
});
