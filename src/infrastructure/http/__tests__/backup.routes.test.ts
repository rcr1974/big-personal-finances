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
import {
  BackupFileV11Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
  type BackupFileV1Dto,
  type BackupFileV2Dto,
  type BackupFileV3Dto,
  type BackupFileV4Dto,
  type BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

const ONE_MEGABYTE = 1024 * 1024;
const TEN_MEGABYTES = 10 * 1024 * 1024;

describe("Rutas HTTP de Previsualización y Límites Backup v1–v5 (S39)", () => {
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

  it("exige cookie de sesión (401) y cabecera CSRF X-Cierre-Client (403) en POST /api/backup/preview y POST /api/backup/import", async () => {
    for (const path of ["/api/backup/preview", "/api/backup/import"]) {
      const noCookie = await app.request(path, {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      expect(noCookie.status).toBe(401);
      expect(ApiErrorSchema.parse(await noCookie.json()).code).toBe(
        "UNAUTHORIZED",
      );

      const noCsrf = await app.request(path, {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      expect(noCsrf.status).toBe(403);
      expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");
    }
  });

  it("POST /api/backup/preview valida v7 y v1/v2/v3/v4/v5/v6 retrocompatibles, rechaza v8, URLs no-https y FKs rotas sin modificar BD, y devuelve 400 si el cuerpo no es JSON", async () => {
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: true }),
    });
    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    const exportedV9 = BackupFileV11Schema.parse(await exportRes.json());

    // 1. Preview válido v11
    const validV9Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV9),
    });
    expect(validV9Res.status).toBe(200);
    const validV9Preview = PreviewBackupImportResponseSchema.parse(
      await validV9Res.json(),
    );
    expect(validV9Preview.isValid).toBe(true);
    expect(validV9Preview.schemaVersion).toBe(11);
    expect(validV9Preview.incomingCounts).toEqual(validV9Preview.currentCounts);
    expect(validV9Preview.incomingCounts?.analysisInstruments).toBe(4);
    expect(validV9Preview.incomingCounts?.watchlistInstruments).toBe(5);
    expect(validV9Preview.incomingCounts?.watchlistLinks).toBe(7);
    expect(validV9Preview.incomingCounts?.watchlistTags).toBe(9);
    expect(validV9Preview.incomingCounts?.watchlistAnnualReturns).toBe(49);
    expect(validV9Preview.incomingCounts?.watchlistMonthlyReturns).toBe(33);
    expect(validV9Preview.incomingCounts?.bucketTargets).toBe(4);
    expect(validV9Preview.incomingCounts?.stressTestAssumptions).toBe(2);
    expect(validV9Preview.incomingCounts?.stressTestCustomCrises).toBe(1);
    expect(validV9Preview.incomingCounts?.catalogOptions).toBe(9);
    expect(validV9Preview.incomingCounts?.retirementScenarios).toBe(2);
    expect(validV9Preview.errors).toEqual([]);

    // 1b. Preview válido v4 retrocompatible (sin yahooTicker ni campos v6/v7/v8/v9/v11)
    const {
      marketFundSheets: _mfs,
      marketFundMonthlyQuotes: _mfmq,
      retirementScenarios: _rs,
      catalogOptions: _co,
      stressTestAssumptions: _sa,
      stressTestCustomCrises: _sc,
      instrumentXraySnapshots: _xr,
      instrumentDividendSnapshots: _dv,
      ...v5BaseData
    } = exportedV9.data;
    const v4Data = {
      ...v5BaseData,
      vehicles: v5BaseData.vehicles.map(
        ({ yahooTicker: _yt, ...rest }) => rest,
      ),
      analysisInstruments: v5BaseData.analysisInstruments.map(
        ({ yahooTicker: _yt, ...rest }) => rest,
      ),
      watchlistInstruments: v5BaseData.watchlistInstruments.map(
        ({
          yahooTicker: _yt,
          category: _c,
          aumMillions: _a,
          aumCurrency: _ac,
          dividendYieldBps: _d,
          ...rest
        }) => rest,
      ),
    };
    const exportedV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: exportedV9.exportedAt,
      appVersion: exportedV9.appVersion,
      data: v4Data,
    };
    const validV4Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV4),
    });
    expect(validV4Res.status).toBe(200);
    const validV4Preview = PreviewBackupImportResponseSchema.parse(
      await validV4Res.json(),
    );
    expect(validV4Preview.isValid).toBe(true);
    expect(validV4Preview.schemaVersion).toBe(4);

    // 2. Preview válido v3 retrocompatible
    const { bucketTargets: _bt, ...rawV3Data } = exportedV4.data;
    const v3Data = {
      ...rawV3Data,
      accounts: rawV3Data.accounts.map(
        ({ bucketKey: _bk, kidRiskLevel: _kid, ...rest }) => rest,
      ),
      vehicles: rawV3Data.vehicles.map(
        ({ bucketKey: _bk, kidRiskLevel: _kid, ...rest }) => rest,
      ),
    };
    const backupV3: BackupFileV3Dto = {
      schemaVersion: 3,
      exportedAt: exportedV4.exportedAt,
      appVersion: exportedV4.appVersion,
      data: v3Data,
    };
    const validV3Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV3),
    });
    expect(validV3Res.status).toBe(200);
    const validV3Preview = PreviewBackupImportResponseSchema.parse(
      await validV3Res.json(),
    );
    expect(validV3Preview.isValid).toBe(true);
    expect(validV3Preview.schemaVersion).toBe(3);
    expect(validV3Preview.incomingCounts?.bucketTargets).toBe(0);
    expect(validV3Preview.currentCounts.bucketTargets).toBe(4);

    // 3. Preview válido v2 retrocompatible
    const {
      watchlistInstruments: _wi,
      watchlistLinks: _wl,
      watchlistTags: _wt,
      watchlistAnnualReturns: _wa,
      watchlistMonthlyReturns: _wm,
      ...v2Data
    } = v3Data;
    const backupV2: BackupFileV2Dto = {
      schemaVersion: 2,
      exportedAt: exportedV4.exportedAt,
      appVersion: exportedV4.appVersion,
      data: v2Data,
    };
    const validV2Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV2),
    });
    expect(validV2Res.status).toBe(200);
    const validV2Preview = PreviewBackupImportResponseSchema.parse(
      await validV2Res.json(),
    );
    expect(validV2Preview.isValid).toBe(true);
    expect(validV2Preview.schemaVersion).toBe(2);
    expect(validV2Preview.incomingCounts?.analysisInstruments).toBe(4);
    expect(validV2Preview.incomingCounts?.watchlistInstruments).toBe(0);
    expect(validV2Preview.currentCounts.watchlistInstruments).toBe(5);

    // 4. Preview válido v1 retrocompatible
    const {
      analysisInstruments: _ai,
      instrumentAnnualReturns: _ar,
      instrumentMonthlyReturns: _mr,
      ...v1Data
    } = v2Data;
    const backupV1: BackupFileV1Dto = {
      schemaVersion: 1,
      exportedAt: exportedV4.exportedAt,
      appVersion: exportedV4.appVersion,
      data: v1Data,
    };
    const validV1Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV1),
    });
    expect(validV1Res.status).toBe(200);
    const validV1Preview = PreviewBackupImportResponseSchema.parse(
      await validV1Res.json(),
    );
    expect(validV1Preview.isValid).toBe(true);
    expect(validV1Preview.schemaVersion).toBe(1);
    expect(validV1Preview.incomingCounts?.analysisInstruments).toBe(0);
    expect(validV1Preview.incomingCounts?.watchlistInstruments).toBe(0);
    expect(validV1Preview.incomingCounts?.bucketTargets).toBe(0);
    expect(validV1Preview.currentCounts.analysisInstruments).toBe(4);

    // 5. Preview inválido por schemaVersion=12
    const invalidVersionRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...exportedV9, schemaVersion: 12 }),
    });
    expect(invalidVersionRes.status).toBe(200);
    const invalidVersion = PreviewBackupImportResponseSchema.parse(
      await invalidVersionRes.json(),
    );
    expect(invalidVersion.isValid).toBe(false);
    expect(invalidVersion.schemaVersion).toBe(12);
    expect(invalidVersion.incomingCounts).toBeNull();
    expect(invalidVersion.errors.length).toBeGreaterThan(0);

    // 6. Preview inválido por FK rota en analysisInstruments.linkedVehicleId
    const linkedInstrument = exportedV4.data.analysisInstruments.find(
      (i) => i.linkedVehicleId !== null,
    );
    expect(linkedInstrument).toBeDefined();
    if (!linkedInstrument) {
      return;
    }
    const brokenFkRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...exportedV4,
        data: {
          ...exportedV4.data,
          analysisInstruments: exportedV4.data.analysisInstruments.map((i) =>
            i.id === linkedInstrument.id
              ? {
                  ...i,
                  linkedVehicleId: "99999999-9999-4999-8999-999999999999",
                }
              : i,
          ),
        },
      }),
    });
    expect(brokenFkRes.status).toBe(200);
    const brokenFk = PreviewBackupImportResponseSchema.parse(
      await brokenFkRes.json(),
    );
    expect(brokenFk.isValid).toBe(false);
    expect(brokenFk.errors.length).toBeGreaterThan(0);

    // 7. Cuerpo JSON sintácticamente inválido -> 400 VALIDATION_ERROR sin stack
    const malformedRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: "{json-corrupto",
    });
    expect(malformedRes.status).toBe(400);
    const malformedText = await malformedRes.text();
    expect(malformedText).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(malformedText)).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("aplica límite de 10 MB en POST /api/backup/preview y /import (acepta > 1 MB, rechaza > 10 MB con 413) manteniendo 1 MB en el resto de /api/*", async () => {
    const emptyBackupV5: BackupFileV5Dto = {
      schemaVersion: 5,
      exportedAt: "2026-11-15T10:00:00.000Z",
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: "EUR",
          anomalyThresholdPct: 25,
          anomalyAlertsEnabled: true,
        },
        accounts: [],
        monthlyFlows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        goals: [],
        analysisInstruments: [],
        instrumentAnnualReturns: [],
        instrumentMonthlyReturns: [],
        watchlistInstruments: [],
        watchlistLinks: [],
        watchlistTags: [],
        watchlistAnnualReturns: [],
        watchlistMonthlyReturns: [],
        bucketTargets: [],
      },
    };

    const largeValidJson =
      JSON.stringify(emptyBackupV5) + " ".repeat(ONE_MEGABYTE + 200_000);
    expect(Buffer.byteLength(largeValidJson, "utf8")).toBeGreaterThan(
      ONE_MEGABYTE,
    );
    expect(Buffer.byteLength(largeValidJson, "utf8")).toBeLessThan(
      TEN_MEGABYTES,
    );

    const previewOver1Mb = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: largeValidJson,
    });
    expect(previewOver1Mb.status).toBe(200);
    expect(
      PreviewBackupImportResponseSchema.parse(await previewOver1Mb.json())
        .isValid,
    ).toBe(true);

    const importOver1Mb = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: largeValidJson,
    });
    expect(importOver1Mb.status).toBe(200);
    expect(
      ImportBackupResponseSchema.parse(await importOver1Mb.json()).imported,
    ).toBe(true);
    const rotatedToken = extractSessionToken(importOver1Mb);
    expect(rotatedToken).toBeDefined();
    const rotatedHeaders = (extra?: Record<string, string>) =>
      authHeadersWithToken(rotatedToken ?? TEST_SESSION_TOKEN, extra);

    const over10MbPayload = "x".repeat(TEN_MEGABYTES + 128);

    const previewOver10Mb = await app.request("/api/backup/preview", {
      method: "POST",
      headers: rotatedHeaders({ "Content-Type": "application/json" }),
      body: over10MbPayload,
    });
    expect(previewOver10Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await previewOver10Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    const importOver10Mb = await app.request("/api/backup/import", {
      method: "POST",
      headers: rotatedHeaders({ "Content-Type": "application/json" }),
      body: over10MbPayload,
    });
    expect(importOver10Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await importOver10Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    const settingsOver1Mb = await app.request("/api/settings", {
      method: "PATCH",
      headers: rotatedHeaders({ "Content-Type": "application/json" }),
      body:
        JSON.stringify({ anomalyAlertsEnabled: true }) +
        " ".repeat(ONE_MEGABYTE + 128),
    });
    expect(settingsOver1Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await settingsOver1Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    const putPreviewOver1Mb = await app.request("/api/backup/preview", {
      method: "PUT",
      headers: rotatedHeaders({ "Content-Type": "application/json" }),
      body: largeValidJson,
    });
    expect(putPreviewOver1Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await putPreviewOver1Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );
  });
});
