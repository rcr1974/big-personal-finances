import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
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
import {
  BackupFileV2Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
  type BackupFileV1Dto,
  type BackupFileV2Dto,
} from "@/shared/contracts/backup.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";
import {
  InstrumentComparisonResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
} from "@/shared/contracts/instruments.contract";

const ONE_MEGABYTE = 1024 * 1024;
const TEN_MEGABYTES = 10 * 1024 * 1024;

describe("Rutas HTTP de Previsualización e Importación Backup v1/v2 (S30)", () => {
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

  it("POST /api/backup/preview valida v2 y v1 retrocompatible, rechaza v3 y FKs rotas sin modificar BD, y devuelve 400 si el cuerpo no es JSON", async () => {
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    const exportedV2 = BackupFileV2Schema.parse(await exportRes.json());

    // 1. Preview válido v2
    const validV2Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV2),
    });
    expect(validV2Res.status).toBe(200);
    const validV2Preview = PreviewBackupImportResponseSchema.parse(
      await validV2Res.json(),
    );
    expect(validV2Preview.isValid).toBe(true);
    expect(validV2Preview.schemaVersion).toBe(2);
    expect(validV2Preview.incomingCounts).toEqual(validV2Preview.currentCounts);
    expect(validV2Preview.incomingCounts?.analysisInstruments).toBe(4);
    expect(validV2Preview.incomingCounts?.instrumentAnnualReturns).toBe(41);
    expect(validV2Preview.incomingCounts?.instrumentMonthlyReturns).toBe(33);
    expect(validV2Preview.errors).toEqual([]);

    // 2. Preview válido v1 retrocompatible
    const {
      analysisInstruments: _ai,
      instrumentAnnualReturns: _ar,
      instrumentMonthlyReturns: _mr,
      ...v1Data
    } = exportedV2.data;
    const backupV1: BackupFileV1Dto = {
      schemaVersion: 1,
      exportedAt: exportedV2.exportedAt,
      appVersion: exportedV2.appVersion,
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
    expect(validV1Preview.currentCounts.analysisInstruments).toBe(4);

    // 3. Preview inválido por schemaVersion=3
    const invalidVersionRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...exportedV2, schemaVersion: 3 }),
    });
    expect(invalidVersionRes.status).toBe(200);
    const invalidVersion = PreviewBackupImportResponseSchema.parse(
      await invalidVersionRes.json(),
    );
    expect(invalidVersion.isValid).toBe(false);
    expect(invalidVersion.schemaVersion).toBe(3);
    expect(invalidVersion.incomingCounts).toBeNull();
    expect(invalidVersion.errors.length).toBeGreaterThan(0);

    // 4. Preview inválido por FK rota en analysisInstruments.linkedVehicleId
    const linkedInstrument = exportedV2.data.analysisInstruments.find(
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
        ...exportedV2,
        data: {
          ...exportedV2.data,
          analysisInstruments: exportedV2.data.analysisInstruments.map((i) =>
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

    // 5. Cuerpo JSON sintácticamente inválido -> 400 VALIDATION_ERROR sin stack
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

  it("POST /api/backup/import ejecuta round-trip HTTP v2, soporta v1 retrocompatible y rechaza FK rota con 400 sin alterar datos existentes", async () => {
    // 1. Cargar demo, capturar Dashboard y Comparador de Análisis, exportar v2
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const dashboardBefore = GetDashboardSnapshotResponseSchema.parse(
      await (
        await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
      ).json(),
    );
    const comparisonBefore = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison", {
          headers: authHeaders(),
        })
      ).json(),
    );

    const exportedV2 = BackupFileV2Schema.parse(
      await (
        await app.request("/api/backup/export", { headers: authHeaders() })
      ).json(),
    );

    // 2. Resetear BD -> Dashboard vacío y solo MSCI World en Análisis
    await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: authHeaders(),
          })
        ).json(),
      ).hasData,
    ).toBe(false);
    const instrumentsAfterReset = ListAnalysisInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/instruments", { headers: authHeaders() })
      ).json(),
    );
    expect(instrumentsAfterReset.instruments).toHaveLength(1);
    expect(instrumentsAfterReset.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );

    // 3. Importar v2 -> 200 y restauración exacta de Dashboard + Comparador
    const importV2Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV2),
    });
    expect(importV2Res.status).toBe(200);
    expect(ImportBackupResponseSchema.parse(await importV2Res.json())).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
        analysisInstruments: 4,
        instrumentAnnualReturns: 41,
        instrumentMonthlyReturns: 33,
      },
    });

    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: authHeaders(),
          })
        ).json(),
      ),
    ).toEqual(dashboardBefore);
    expect(
      InstrumentComparisonResponseSchema.parse(
        await (
          await app.request("/api/instruments/comparison", {
            headers: authHeaders(),
          })
        ).json(),
      ),
    ).toEqual(comparisonBefore);

    // 4. Intentar importar v2 con FK rota -> 400 VALIDATION_ERROR y datos intactos
    const firstFlow = exportedV2.data.monthlyFlows[0];
    if (!firstFlow) {
      return;
    }
    const invalidImportRes = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...exportedV2,
        data: {
          ...exportedV2.data,
          monthlyFlows: [
            {
              ...firstFlow,
              accountId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
      }),
    });
    expect(invalidImportRes.status).toBe(400);
    const rawError = await invalidImportRes.text();
    expect(rawError).not.toContain("stack");
    const parsedError = ApiErrorSchema.parse(JSON.parse(rawError));
    expect(parsedError.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(parsedError.details?.errors)).toBe(true);

    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: authHeaders(),
          })
        ).json(),
      ),
    ).toEqual(dashboardBefore);

    // 5. Importar backup v1 retrocompatible -> 200 y deja solo MSCI World en Análisis
    const {
      analysisInstruments: _ai,
      instrumentAnnualReturns: _ar,
      instrumentMonthlyReturns: _mr,
      ...v1Data
    } = exportedV2.data;
    const backupV1: BackupFileV1Dto = {
      schemaVersion: 1,
      exportedAt: exportedV2.exportedAt,
      appVersion: exportedV2.appVersion,
      data: v1Data,
    };
    const importV1Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV1),
    });
    expect(importV1Res.status).toBe(200);
    const instrumentsAfterV1 = ListAnalysisInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/instruments", { headers: authHeaders() })
      ).json(),
    );
    expect(instrumentsAfterV1.instruments).toHaveLength(1);
    expect(instrumentsAfterV1.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(instrumentsAfterV1.instruments[0]?.annualYearsCount).toBe(25);
  });

  it("aplica límite de 10 MB en POST /api/backup/preview y /import (acepta > 1 MB, rechaza > 10 MB con 413) manteniendo 1 MB en el resto de /api/*", async () => {
    const emptyBackupV2: BackupFileV2Dto = {
      schemaVersion: 2,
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
      },
    };

    const largeValidJson =
      JSON.stringify(emptyBackupV2) + " ".repeat(ONE_MEGABYTE + 200_000);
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

    const over10MbPayload = "x".repeat(TEN_MEGABYTES + 128);

    const previewOver10Mb = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: over10MbPayload,
    });
    expect(previewOver10Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await previewOver10Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    const importOver10Mb = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: over10MbPayload,
    });
    expect(importOver10Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await importOver10Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    const settingsOver1Mb = await app.request("/api/settings", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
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
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: largeValidJson,
    });
    expect(putPreviewOver1Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await putPreviewOver1Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );
  });
});
