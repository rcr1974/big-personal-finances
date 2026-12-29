import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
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
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  CustomStressCrisisDtoSchema,
  EvaluateStressTestResponseSchema,
  STRESS_MAX_CUSTOM_CRISES,
  StressTestAssumptionDtoSchema,
} from "@/shared/contracts/stress-test.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

const VALID_CUSTOM_CRISIS_PAYLOAD = {
  name: "Crisis de deuda soberana europea (2011)",
  peakMonth: "2011-04",
  troughMonth: "2011-09",
  recoveryMonths: 16,
  msciWorldDrawdownBps: -1750,
  balanced6040DrawdownBps: -980,
  bondEurDrawdownBps: 180,
  cashEurDrawdownBps: 40,
  goldEurDrawdownBps: 1450,
  alternativesDrawdownBps: -1100,
  description: "Tensión periférica de la zona euro en 2011.",
};

describe("Rutas HTTP CRUD /api/stress-test/assumptions y /custom-crises (S61)", () => {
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

  async function createLocalVehicle(name = "Fondo Global") {
    const res = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 1_500_000,
        startMonth: "2024-01",
        bucketKey: "liquid_growth",
      }),
    });
    expect(res.status).toBe(201);
    return VehicleDtoSchema.parse(await res.json());
  }

  it("aplica guardrails OWASP (401, 403 CSRF/Origin y 400 sin stack por UUID/JSON inválido)", async () => {
    const randomUuid = crypto.randomUUID();

    // 401 sin cookie en mutaciones
    const unauthPut = await app.request(
      `/api/stress-test/assumptions/${randomUuid}`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Origin: "http://127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode: "auto" }),
      },
    );
    expect(unauthPut.status).toBe(401);

    // 403 sin X-Cierre-Client: web
    const noClientHeader = await app.request("/api/stress-test/custom-crises", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(VALID_CUSTOM_CRISIS_PAYLOAD),
    });
    expect(noClientHeader.status).toBe(403);

    // 403 con Origin malicioso
    const badOrigin = await app.request(
      `/api/stress-test/custom-crises/${randomUuid}`,
      {
        method: "DELETE",
        headers: authHeaders({ Origin: "https://evil.example" }),
      },
    );
    expect(badOrigin.status).toBe(403);

    // 400 por UUID inválido y JSON malformado sin stack
    const badUuidRes = await app.request(
      "/api/stress-test/assumptions/not-a-uuid",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ mode: "auto" }),
      },
    );
    expect(badUuidRes.status).toBe(400);
    const badUuidRaw = await badUuidRes.text();
    expect(badUuidRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badUuidRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const badDeleteUuidRes = await app.request(
      "/api/stress-test/assumptions/not-a-uuid",
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(badDeleteUuidRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badDeleteUuidRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const badJsonRes = await app.request("/api/stress-test/custom-crises", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{bad-json",
    });
    expect(badJsonRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badJsonRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("gestiona PUT/DELETE /api/stress-test/assumptions/:vehicleId con validación, preservación de ID y aislamiento userId", async () => {
    const localVehicle = await createLocalVehicle();
    const otherVehicle = await container.useCases.vehicles.create.execute(
      "other-user",
      {
        name: "Vehículo Ajeno",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 2_000_000,
        startMonth: "2024-01",
      },
    );

    // 404 para vehículo inexistente o perteneciente a otro usuario
    for (const targetId of [crypto.randomUUID(), otherVehicle.id]) {
      const notFoundPut = await app.request(
        `/api/stress-test/assumptions/${targetId}`,
        {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            mode: "proxy",
            proxyKey: "mixed_balanced_eur",
          }),
        },
      );
      expect(notFoundPut.status).toBe(404);
      expect(ApiErrorSchema.parse(await notFoundPut.json()).code).toBe(
        "NOT_FOUND",
      );

      const notFoundDel = await app.request(
        `/api/stress-test/assumptions/${targetId}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        },
      );
      expect(notFoundDel.status).toBe(404);
      expect(ApiErrorSchema.parse(await notFoundDel.json()).code).toBe(
        "NOT_FOUND",
      );
    }

    // 400 cuando faltan campos obligatorios según el modo
    for (const invalidBody of [
      { mode: "proxy", proxyKey: null },
      { mode: "manual", manualSensitivityBps: 8000 },
      { mode: "manual", manualCrisisShockBps: -3000 },
    ]) {
      const invalidRes = await app.request(
        `/api/stress-test/assumptions/${localVehicle.id}`,
        {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(invalidBody),
        },
      );
      expect(invalidRes.status).toBe(400);
      expect(ApiErrorSchema.parse(await invalidRes.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // Crear supuesto en modo proxy
    const createRes = await app.request(
      `/api/stress-test/assumptions/${localVehicle.id}`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          mode: "proxy",
          proxyKey: "gold_eur",
          notes: "Cobertura en oro",
        }),
      },
    );
    expect(createRes.status).toBe(200);
    const created = StressTestAssumptionDtoSchema.parse(await createRes.json());
    expect(created.vehicleId).toBe(localVehicle.id);
    expect(created.mode).toBe("proxy");
    expect(created.proxyKey).toBe("gold_eur");
    expect(created.notes).toBe("Cobertura en oro");

    // Actualizar mismo vehículo a modo manual (debe preservar id y avanzar updatedAt)
    clock.setIso("2026-06-15T12:00:00.000Z");
    const updateRes = await app.request(
      `/api/stress-test/assumptions/${localVehicle.id}`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          mode: "manual",
          proxyKey: "equity_global_eur",
          manualSensitivityBps: 12000,
          manualCrisisShockBps: -3500,
          notes: "Estimación conservadora",
        }),
      },
    );
    expect(updateRes.status).toBe(200);
    const updated = StressTestAssumptionDtoSchema.parse(await updateRes.json());
    expect(updated.id).toBe(created.id);
    expect(updated.mode).toBe("manual");
    expect(updated.manualSensitivityBps).toBe(12000);
    expect(updated.manualCrisisShockBps).toBe(-3500);
    expect(updated.updatedAt).toBe("2026-06-15T12:00:00.000Z");

    // Verificar reflejo en /evaluate
    const evalAfterPut = EvaluateStressTestResponseSchema.parse(
      await (
        await app.request("/api/stress-test/evaluate", {
          method: "POST",
          headers: authHeaders(),
        })
      ).json(),
    );
    const evaluatedVehicle = evalAfterPut.sensitivity.vehicles.find(
      (v) => v.vehicleId === localVehicle.id,
    );
    expect(evaluatedVehicle?.resolvedSource).toBe("manual_override");
    expect(evaluatedVehicle?.estimatedShockBps).toBe(-2400);

    // DELETE restablece al modo automático por defecto y es idempotente
    const delRes = await app.request(
      `/api/stress-test/assumptions/${localVehicle.id}`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delRes.status).toBe(204);

    const delAgain = await app.request(
      `/api/stress-test/assumptions/${localVehicle.id}`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delAgain.status).toBe(204);

    const evalAfterDel = EvaluateStressTestResponseSchema.parse(
      await (
        await app.request("/api/stress-test/evaluate", {
          method: "POST",
          headers: authHeaders(),
        })
      ).json(),
    );
    const resetVehicle = evalAfterDel.sensitivity.vehicles.find(
      (v) => v.vehicleId === localVehicle.id,
    );
    expect(resetVehicle?.assumptionMode).toBe("auto");
    expect(resetVehicle?.assumption).toBeNull();
  });

  it("gestiona CRUD de /api/stress-test/custom-crises rechazando crisis incompletas, incoherentes o ajenas", async () => {
    await createLocalVehicle();

    // 1. Rechazo estricto 400 ante campos incompletos, fechas incoherentes, signo inválido o mes futuro
    const invalidPayloads: Array<Record<string, unknown>> = [
      // Falta un campo obligatorio (alternativesDrawdownBps)
      {
        name: VALID_CUSTOM_CRISIS_PAYLOAD.name,
        peakMonth: VALID_CUSTOM_CRISIS_PAYLOAD.peakMonth,
        troughMonth: VALID_CUSTOM_CRISIS_PAYLOAD.troughMonth,
        recoveryMonths: VALID_CUSTOM_CRISIS_PAYLOAD.recoveryMonths,
        msciWorldDrawdownBps: VALID_CUSTOM_CRISIS_PAYLOAD.msciWorldDrawdownBps,
        balanced6040DrawdownBps:
          VALID_CUSTOM_CRISIS_PAYLOAD.balanced6040DrawdownBps,
        bondEurDrawdownBps: VALID_CUSTOM_CRISIS_PAYLOAD.bondEurDrawdownBps,
        cashEurDrawdownBps: VALID_CUSTOM_CRISIS_PAYLOAD.cashEurDrawdownBps,
        goldEurDrawdownBps: VALID_CUSTOM_CRISIS_PAYLOAD.goldEurDrawdownBps,
      },
      // troughMonth < peakMonth
      {
        ...VALID_CUSTOM_CRISIS_PAYLOAD,
        peakMonth: "2011-10",
        troughMonth: "2011-09",
      },
      // msciWorldDrawdownBps >= 0
      {
        ...VALID_CUSTOM_CRISIS_PAYLOAD,
        msciWorldDrawdownBps: 0,
      },
      // recoveryMonths <= 0
      {
        ...VALID_CUSTOM_CRISIS_PAYLOAD,
        recoveryMonths: 0,
      },
      // Mes futuro respecto al Clock (2026-06)
      {
        ...VALID_CUSTOM_CRISIS_PAYLOAD,
        peakMonth: "2026-05",
        troughMonth: "2026-07",
      },
    ];

    for (const payload of invalidPayloads) {
      const badCreate = await app.request("/api/stress-test/custom-crises", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });
      expect(badCreate.status).toBe(400);
      expect(ApiErrorSchema.parse(await badCreate.json()).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // 2. Creación válida (201) y evaluación seleccionando la nueva crisis
    const createRes = await app.request("/api/stress-test/custom-crises", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(VALID_CUSTOM_CRISIS_PAYLOAD),
    });
    expect(createRes.status).toBe(201);
    const created = CustomStressCrisisDtoSchema.parse(await createRes.json());
    expect(created.name).toBe(VALID_CUSTOM_CRISIS_PAYLOAD.name);
    expect(created.createdAt).toBe("2026-06-15T10:00:00.000Z");

    const evalWithCustom = EvaluateStressTestResponseSchema.parse(
      await (
        await app.request("/api/stress-test/evaluate", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ crisisId: created.id }),
        })
      ).json(),
    );
    expect(evalWithCustom.episodes).toHaveLength(5);
    expect(evalWithCustom.crisisReplay.activeEpisode.id).toBe(created.id);
    expect(evalWithCustom.crisisReplay.activeEpisode.isSystem).toBe(false);

    // 3. Actualización válida (200) preservando createdAt y avanzando updatedAt
    clock.setIso("2026-06-15T15:30:00.000Z");
    const badPatch = await app.request(
      `/api/stress-test/custom-crises/${created.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          ...VALID_CUSTOM_CRISIS_PAYLOAD,
          troughMonth: "2011-01",
        }),
      },
    );
    expect(badPatch.status).toBe(400);
    expect(ApiErrorSchema.parse(await badPatch.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const updateRes = await app.request(
      `/api/stress-test/custom-crises/${created.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          ...VALID_CUSTOM_CRISIS_PAYLOAD,
          name: "Crisis Eurozona 2011 (ajustada)",
          msciWorldDrawdownBps: -1900,
        }),
      },
    );
    expect(updateRes.status).toBe(200);
    const updated = CustomStressCrisisDtoSchema.parse(await updateRes.json());
    expect(updated.id).toBe(created.id);
    expect(updated.name).toBe("Crisis Eurozona 2011 (ajustada)");
    expect(updated.msciWorldDrawdownBps).toBe(-1900);
    expect(updated.createdAt).toBe("2026-06-15T10:00:00.000Z");
    expect(updated.updatedAt).toBe("2026-06-15T15:30:00.000Z");

    // 4. Protección de episodios del sistema (400) y aislamiento userId (404)
    const patchSystem = await app.request(
      "/api/stress-test/custom-crises/gfc_2007_2009",
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(VALID_CUSTOM_CRISIS_PAYLOAD),
      },
    );
    expect(patchSystem.status).toBe(400);
    expect(ApiErrorSchema.parse(await patchSystem.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const deleteSystem = await app.request(
      "/api/stress-test/custom-crises/gfc_2007_2009",
      { method: "DELETE", headers: authHeaders() },
    );
    expect(deleteSystem.status).toBe(400);
    expect(ApiErrorSchema.parse(await deleteSystem.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const otherCrisis =
      await container.useCases.stressTest.createCustomCrisis.execute(
        "other-user",
        VALID_CUSTOM_CRISIS_PAYLOAD,
      );
    for (const targetId of [crypto.randomUUID(), otherCrisis.id]) {
      const patchForeign = await app.request(
        `/api/stress-test/custom-crises/${targetId}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(VALID_CUSTOM_CRISIS_PAYLOAD),
        },
      );
      expect(patchForeign.status).toBe(404);
      expect(ApiErrorSchema.parse(await patchForeign.json()).code).toBe(
        "NOT_FOUND",
      );

      const deleteForeign = await app.request(
        `/api/stress-test/custom-crises/${targetId}`,
        { method: "DELETE", headers: authHeaders() },
      );
      expect(deleteForeign.status).toBe(404);
      expect(ApiErrorSchema.parse(await deleteForeign.json()).code).toBe(
        "NOT_FOUND",
      );
    }

    // 5. Borrado propio (204) y desaparición en /evaluate
    const delRes = await app.request(
      `/api/stress-test/custom-crises/${created.id}`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delRes.status).toBe(204);

    const evalAfterDelete = EvaluateStressTestResponseSchema.parse(
      await (
        await app.request("/api/stress-test/evaluate", {
          method: "POST",
          headers: authHeaders(),
        })
      ).json(),
    );
    expect(evalAfterDelete.episodes).toHaveLength(4);

    // 6. Tope de 100 episodios personalizados coherente con BackupFileV7Schema
    const bulkCrises = Array.from(
      { length: STRESS_MAX_CUSTOM_CRISES },
      (_, index) =>
        createCustomStressCrisis({
          id: crypto.randomUUID(),
          userId: "local-user",
          ...VALID_CUSTOM_CRISIS_PAYLOAD,
          name: `Crisis lote ${index + 1}`,
          nowIso: clock.nowIso(),
        }),
    );
    await container.repositories.stressTestCustomCrises.insertMany(
      "local-user",
      bulkCrises,
    );
    const overLimitRes = await app.request("/api/stress-test/custom-crises", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(VALID_CUSTOM_CRISIS_PAYLOAD),
    });
    expect(overLimitRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await overLimitRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });
});
