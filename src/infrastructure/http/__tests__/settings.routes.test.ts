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
  authHeadersWithToken,
  extractSessionToken,
} from "@/infrastructure/http/__tests__/test-auth";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  BackupFileSchema,
  BackupFileV11Schema,
} from "@/shared/contracts/backup.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  AppSettingsDtoSchema,
  LoadDemoDataResponseSchema,
  ResetAppDataResponseSchema,
} from "@/shared/contracts/settings.contract";

describe("Rutas HTTP de Ajustes y Exportación Backup S22", () => {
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

  it("exige cookie de sesión (401) en GET /api/settings y GET /api/backup/export, y cabecera CSRF (403) en mutaciones", async () => {
    const resSettings = await app.request("/api/settings", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(resSettings.status).toBe(401);
    expect(ApiErrorSchema.parse(await resSettings.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const resExport = await app.request("/api/backup/export", {
      method: "GET",
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(resExport.status).toBe(401);
    expect(ApiErrorSchema.parse(await resExport.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const resResetNoCsrf = await app.request("/api/settings/reset", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(resResetNoCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await resResetNoCsrf.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace en PATCH /api/settings con umbral inválido o cuerpo vacío", async () => {
    const resOutOfRange = await app.request("/api/settings", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ anomalyThresholdPct: 4 }),
    });
    expect(resOutOfRange.status).toBe(400);
    const raw = await resOutOfRange.text();
    expect(raw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe("VALIDATION_ERROR");

    const resEmpty = await app.request("/api/settings", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    expect(resEmpty.status).toBe(400);
    expect(ApiErrorSchema.parse(await resEmpty.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("exige confirmación explícita en POST /api/settings/reset y POST /api/settings/demo-data (400 VALIDATION_ERROR sin body válido)", async () => {
    const resResetNoBody = await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(resResetNoBody.status).toBe(400);
    expect(ApiErrorSchema.parse(await resResetNoBody.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const resResetWrongKeyword = await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmation: "borrar" }),
    });
    expect(resResetWrongKeyword.status).toBe(400);
    expect(ApiErrorSchema.parse(await resResetWrongKeyword.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const resDemoNoBody = await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(resDemoNoBody.status).toBe(400);
    expect(ApiErrorSchema.parse(await resDemoNoBody.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const resDemoFalse = await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: false }),
    });
    expect(resDemoFalse.status).toBe(400);
    expect(ApiErrorSchema.parse(await resDemoFalse.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("ejecuta el flujo completo HTTP: GET/PATCH /api/settings, POST /api/settings/demo-data, GET /api/backup/export y POST /api/settings/reset", async () => {
    // 1. GET /api/settings devuelve defaults
    const getInitial = await app.request("/api/settings", {
      headers: authHeaders(),
    });
    expect(getInitial.status).toBe(200);
    const initialSettings = AppSettingsDtoSchema.parse(await getInitial.json());
    expect(initialSettings).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
      lastBackupAt: null,
      updatedAt: "2026-11-15T10:00:00.000Z",
    });

    // 2. PATCH /api/settings actualiza preferencias
    clock.setIso("2026-11-16T11:00:00.000Z");
    const patchRes = await app.request("/api/settings", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        anomalyThresholdPct: 35,
        anomalyAlertsEnabled: false,
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = AppSettingsDtoSchema.parse(await patchRes.json());
    expect(patched.anomalyThresholdPct).toBe(35);
    expect(patched.anomalyAlertsEnabled).toBe(false);
    expect(patched.lastBackupAt).toBeNull();
    expect(patched.updatedAt).toBe("2026-11-16T11:00:00.000Z");

    // 3. POST /api/settings/demo-data puebla las 15 tablas (patrimonio + análisis + watchlist)
    clock.setIso("2026-11-17T09:00:00.000Z");
    const demoRes = await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: true }),
    });
    expect(demoRes.status).toBe(200);
    const demoBody = LoadDemoDataResponseSchema.parse(await demoRes.json());
    expect(demoBody.loaded).toBe(true);
    expect(demoBody.counts).toEqual({
      accounts: 3,
      monthlyFlows: 18,
      vehicles: 4,
      valuations: 24,
      transactions: 8,
      goals: 3,
      analysisInstruments: 4,
      instrumentAnnualReturns: 41,
      instrumentMonthlyReturns: 33,
      watchlistInstruments: 5,
      watchlistLinks: 7,
      watchlistTags: 9,
      watchlistAnnualReturns: 49,
      watchlistMonthlyReturns: 33,
      bucketTargets: 4,
      instrumentXraySnapshots: 6,
      instrumentDividendSnapshots: 2,
      stressTestAssumptions: 2,
      stressTestCustomCrises: 1,
      catalogOptions: 9,
      retirementScenarios: 2,
      marketFundSheets: 3,
      marketFundMonthlyQuotes: 132,
    });

    // 4. GET /api/backup/export devuelve BackupFileV11Schema (schemaVersion: 11) y actualiza lastBackupAt
    clock.setIso("2026-11-18T14:20:00.000Z");
    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    expect(exportRes.status).toBe(200);
    const backup = BackupFileV11Schema.parse(await exportRes.json());
    expect(BackupFileSchema.parse(backup).schemaVersion).toBe(11);
    expect(backup.schemaVersion).toBe(11);
    expect(backup.exportedAt).toBe("2026-11-18T14:20:00.000Z");
    expect(backup.data.accounts).toHaveLength(3);
    expect(backup.data.vehicles).toHaveLength(4);
    expect(backup.data.monthlyFlows).toHaveLength(18);
    expect(backup.data.valuations).toHaveLength(24);
    expect(backup.data.transactions).toHaveLength(8);
    expect(backup.data.goals).toHaveLength(3);
    expect(backup.data.analysisInstruments).toHaveLength(4);
    expect(backup.data.instrumentAnnualReturns).toHaveLength(41);
    expect(backup.data.instrumentMonthlyReturns).toHaveLength(33);
    expect(backup.data.watchlistInstruments).toHaveLength(5);
    expect(backup.data.watchlistLinks).toHaveLength(7);
    expect(backup.data.watchlistTags).toHaveLength(9);
    expect(backup.data.watchlistAnnualReturns).toHaveLength(49);
    expect(backup.data.watchlistMonthlyReturns).toHaveLength(33);
    expect(backup.data.bucketTargets).toHaveLength(4);

    const afterExportSettingsRes = await app.request("/api/settings", {
      headers: authHeaders(),
    });
    expect(afterExportSettingsRes.status).toBe(200);
    const afterExportSettings = AppSettingsDtoSchema.parse(
      await afterExportSettingsRes.json(),
    );
    expect(afterExportSettings.lastBackupAt).toBe("2026-11-18T14:20:00.000Z");

    // 5. POST /api/settings/reset borra todo, rota cookie de sesión, restablece defaults y re-siembra MSCI World
    clock.setIso("2026-11-19T18:00:00.000Z");
    const resetRes = await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmation: "BORRAR" }),
    });
    expect(resetRes.status).toBe(200);
    expect(ResetAppDataResponseSchema.parse(await resetRes.json())).toEqual({
      reset: true,
    });
    const rotatedToken = extractSessionToken(resetRes);
    expect(rotatedToken).toBeDefined();
    expect(rotatedToken).not.toBe(TEST_SESSION_TOKEN);
    const staleCookieRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    expect(staleCookieRes.status).toBe(401);

    const afterResetExportRes = await app.request("/api/backup/export", {
      headers: authHeadersWithToken(rotatedToken ?? TEST_SESSION_TOKEN),
    });
    expect(afterResetExportRes.status).toBe(200);
    const afterResetBackup = BackupFileV11Schema.parse(
      await afterResetExportRes.json(),
    );
    expect(afterResetBackup.data.accounts).toEqual([]);
    expect(afterResetBackup.data.monthlyFlows).toEqual([]);
    expect(afterResetBackup.data.vehicles).toEqual([]);
    expect(afterResetBackup.data.valuations).toEqual([]);
    expect(afterResetBackup.data.transactions).toEqual([]);
    expect(afterResetBackup.data.goals).toEqual([]);
    expect(afterResetBackup.data.bucketTargets).toEqual([]);
    expect(afterResetBackup.data.analysisInstruments).toHaveLength(1);
    expect(afterResetBackup.data.analysisInstruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(afterResetBackup.data.instrumentAnnualReturns).toHaveLength(25);
    expect(afterResetBackup.data.instrumentMonthlyReturns).toEqual([]);
    expect(afterResetBackup.data.watchlistInstruments).toHaveLength(1);
    expect(afterResetBackup.data.watchlistInstruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(afterResetBackup.data.watchlistAnnualReturns).toHaveLength(25);
    expect(afterResetBackup.data.watchlistLinks).toEqual([]);
    expect(afterResetBackup.data.watchlistTags).toEqual([]);
    expect(afterResetBackup.data.watchlistMonthlyReturns).toEqual([]);
    expect(afterResetBackup.data.settings).toEqual({
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
    });
  });
});
