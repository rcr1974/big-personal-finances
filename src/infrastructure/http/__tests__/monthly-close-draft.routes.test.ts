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
  GetMonthlyCloseDraftResponseSchema,
  PreviewMonthlyCloseResponseSchema,
  SaveMonthlyCloseDraftResponseSchema,
} from "@/shared/contracts/monthly-close.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/monthly-close (S15)", () => {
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

  it("exige sesión válida en GET/POST/PUT (401) y cabecera CSRF en POST/PUT (403)", async () => {
    const unauthDraft = await app.request("/api/monthly-close/draft", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthDraft.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthDraft.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const unauthPreview = await app.request("/api/monthly-close/preview", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ yearMonth: "2026-11", flows: [], valuations: [] }),
    });
    expect(unauthPreview.status).toBe(401);

    const noCsrfPreview = await app.request("/api/monthly-close/preview", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ yearMonth: "2026-11", flows: [], valuations: [] }),
    });
    expect(noCsrfPreview.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfPreview.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfSave = await app.request("/api/monthly-close/draft", {
      method: "PUT",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ yearMonth: "2026-11", flows: [], valuations: [] }),
    });
    expect(noCsrfSave.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfSave.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("GET /draft, POST /preview (solo lectura + ±25%) y PUT /draft cumplen sus esquemas Zod de extremo a extremo", async () => {
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 400_000,
        startMonth: "2026-10",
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
        startMonth: "2026-10",
      }),
    });
    const veh = VehicleDtoSchema.parse(await vehRes.json());

    // 1. GET /api/monthly-close/draft (sin query -> sugiere 2026-11 con skippedMonths: ["2026-10"])
    const draftRes = await app.request("/api/monthly-close/draft", {
      headers: authHeaders(),
    });
    expect(draftRes.status).toBe(200);
    const draft = GetMonthlyCloseDraftResponseSchema.parse(
      await draftRes.json(),
    );
    expect(draft.yearMonth).toBe("2026-11");
    expect(draft.skippedMonths).toEqual(["2026-10"]);
    expect(draft.accountFlows).toHaveLength(1);
    expect(draft.vehicleValuations).toHaveLength(1);
    expect(draft.vehicleValuations[0]?.hasExplicitValuation).toBe(false);

    // 2. POST /api/monthly-close/preview (simula variación +30% en vehículo sin escribir en BD)
    const previewRes = await app.request("/api/monthly-close/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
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
            totalValueCents: 1_300_000,
          },
        ],
      }),
    });
    expect(previewRes.status).toBe(200);
    const preview = PreviewMonthlyCloseResponseSchema.parse(
      await previewRes.json(),
    );
    expect(preview.before.netWorthCents).toBe(1_400_000);
    expect(preview.after.netWorthCents).toBe(1_750_000);
    expect(preview.netWorthDeltaCents).toBe(350_000);
    expect(preview.monthlySavingsCents).toBe(50_000);
    expect(preview.savingsRateRatio).toBe(0.25);
    expect(preview.anomalies).toHaveLength(1);
    expect(preview.anomalies[0]?.code).toBe("VEHICLE_VALUATION_ANOMALY");

    // Verificamos que preview NO guardó valoración explícita
    const draftAfterPreviewRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      { headers: authHeaders() },
    );
    const draftAfterPreview = GetMonthlyCloseDraftResponseSchema.parse(
      await draftAfterPreviewRes.json(),
    );
    expect(draftAfterPreview.vehicleValuations[0]?.hasExplicitValuation).toBe(
      false,
    );

    // 3. PUT /api/monthly-close/draft guarda el borrador con isClosed=false y valoración explícita
    const saveRes = await app.request("/api/monthly-close/draft", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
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
            totalValueCents: 1_100_000,
            infoUnits: "100",
            infoUnitPriceCents: 11_000,
          },
        ],
      }),
    });
    expect(saveRes.status).toBe(200);
    const saved = SaveMonthlyCloseDraftResponseSchema.parse(
      await saveRes.json(),
    );
    expect(saved).toEqual({
      yearMonth: "2026-11",
      savedFlowsCount: 1,
      savedValuationsCount: 1,
    });

    const draftAfterSaveRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-11",
      { headers: authHeaders() },
    );
    const draftAfterSave = GetMonthlyCloseDraftResponseSchema.parse(
      await draftAfterSaveRes.json(),
    );
    expect(draftAfterSave.isMonthClosed).toBe(false);
    expect(draftAfterSave.accountFlows[0]?.incomeCents).toBe(200_000);
    expect(draftAfterSave.vehicleValuations[0]?.hasExplicitValuation).toBe(
      true,
    );
    expect(draftAfterSave.vehicleValuations[0]?.totalValueCents).toBe(
      1_100_000,
    );
  });

  it("devuelve 400 VALIDATION_ERROR (sin stack) ante query/payload inválido y 404 NOT_FOUND ante entidades ajenas", async () => {
    const badQueryRes = await app.request(
      "/api/monthly-close/draft?yearMonth=2026-13",
      { headers: authHeaders() },
    );
    expect(badQueryRes.status).toBe(400);
    const badQueryRaw = await badQueryRes.text();
    expect(badQueryRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badQueryRaw)).code).toBe(
      "VALIDATION_ERROR",
    );

    const badPayloadRes = await app.request("/api/monthly-close/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [
          {
            accountId: "not-a-uuid",
            incomeCents: -10,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    });
    expect(badPayloadRes.status).toBe(400);
    const badPayloadRaw = await badPayloadRes.text();
    expect(badPayloadRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badPayloadRaw)).code).toBe(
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

    const foreignPreviewRes = await app.request("/api/monthly-close/preview", {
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
    expect(foreignPreviewRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignPreviewRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const foreignSaveRes = await app.request("/api/monthly-close/draft", {
      method: "PUT",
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
    expect(foreignSaveRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignSaveRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const badJsonRes = await app.request("/api/monthly-close/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{json-roto",
    });
    expect(badJsonRes.status).toBe(400);
    const badJsonRaw = await badJsonRes.text();
    expect(badJsonRaw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(badJsonRaw)).code).toBe(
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

    const foreignVehSaveRes = await app.request("/api/monthly-close/draft", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        yearMonth: "2026-11",
        flows: [],
        valuations: [
          {
            vehicleId: foreignVeh.id,
            totalValueCents: 510_000,
          },
        ],
      }),
    });
    expect(foreignVehSaveRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await foreignVehSaveRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });
});
