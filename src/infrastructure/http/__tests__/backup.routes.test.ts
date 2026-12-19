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
import {
  BackupFileSchema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
  type BackupFileDto,
} from "@/shared/contracts/backup.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";

const ONE_MEGABYTE = 1024 * 1024;
const TEN_MEGABYTES = 10 * 1024 * 1024;

describe("Rutas HTTP de Previsualización e Importación Backup S23", () => {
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

  it("POST /api/backup/preview devuelve 200 con isValid=true/false sin modificar BD, y 400 si el cuerpo no es JSON", async () => {
    // Cargar demo y exportar un backup real
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    const exportedBackup = BackupFileSchema.parse(await exportRes.json());

    // 1. Preview válido
    const validRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedBackup),
    });
    expect(validRes.status).toBe(200);
    const validPreview = PreviewBackupImportResponseSchema.parse(
      await validRes.json(),
    );
    expect(validPreview.isValid).toBe(true);
    expect(validPreview.schemaVersion).toBe(1);
    expect(validPreview.incomingCounts).toEqual(validPreview.currentCounts);
    expect(validPreview.errors).toEqual([]);

    // 2. Preview inválido por schemaVersion=2
    const invalidVersionRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...exportedBackup, schemaVersion: 2 }),
    });
    expect(invalidVersionRes.status).toBe(200);
    const invalidVersion = PreviewBackupImportResponseSchema.parse(
      await invalidVersionRes.json(),
    );
    expect(invalidVersion.isValid).toBe(false);
    expect(invalidVersion.schemaVersion).toBe(2);
    expect(invalidVersion.incomingCounts).toBeNull();
    expect(invalidVersion.errors.length).toBeGreaterThan(0);

    // 3. Preview inválido por FK rota
    const firstFlow = exportedBackup.data.monthlyFlows[0];
    expect(firstFlow).toBeDefined();
    if (!firstFlow) {
      return;
    }
    const brokenFkRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...exportedBackup,
        data: {
          ...exportedBackup.data,
          monthlyFlows: [
            {
              ...firstFlow,
              accountId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
      }),
    });
    expect(brokenFkRes.status).toBe(200);
    const brokenFk = PreviewBackupImportResponseSchema.parse(
      await brokenFkRes.json(),
    );
    expect(brokenFk.isValid).toBe(false);
    expect(brokenFk.errors.length).toBeGreaterThan(0);

    // 4. Cuerpo JSON sintácticamente inválido -> 400 VALIDATION_ERROR sin stack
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

  it("POST /api/backup/import restaura atómicamente en round-trip HTTP y rechaza FK rota con 400 VALIDATION_ERROR sin alterar datos existentes", async () => {
    // 1. Cargar demo, guardar snapshot del dashboard y exportar JSON
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const dashboardBeforeRes = await app.request("/api/dashboard?range=6m", {
      headers: authHeaders(),
    });
    const dashboardBefore = GetDashboardSnapshotResponseSchema.parse(
      await dashboardBeforeRes.json(),
    );

    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    const exportedBackup = BackupFileSchema.parse(await exportRes.json());

    // 2. Resetear BD
    await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders(),
    });
    const dashboardEmptyRes = await app.request("/api/dashboard?range=6m", {
      headers: authHeaders(),
    });
    expect(
      GetDashboardSnapshotResponseSchema.parse(await dashboardEmptyRes.json()).hasData,
    ).toBe(false);

    // 3. Importar el JSON exportado -> 200
    const importRes = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedBackup),
    });
    expect(importRes.status).toBe(200);
    const importBody = ImportBackupResponseSchema.parse(await importRes.json());
    expect(importBody).toEqual({
      imported: true,
      counts: {
        accounts: 3,
        monthlyFlows: 18,
        vehicles: 4,
        valuations: 24,
        transactions: 8,
        goals: 3,
      },
    });

    const dashboardAfterRes = await app.request("/api/dashboard?range=6m", {
      headers: authHeaders(),
    });
    const dashboardAfter = GetDashboardSnapshotResponseSchema.parse(
      await dashboardAfterRes.json(),
    );
    expect(dashboardAfter).toEqual(dashboardBefore);

    // 4. Intentar importar un backup con FK rota -> 400 VALIDATION_ERROR y datos actuales intactos
    const firstFlow = exportedBackup.data.monthlyFlows[0];
    if (!firstFlow) {
      return;
    }
    const invalidImportRes = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...exportedBackup,
        data: {
          ...exportedBackup.data,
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

    // Los datos restaurados previamente permanecen intactos
    const dashboardStillIntactRes = await app.request(
      "/api/dashboard?range=6m",
      { headers: authHeaders() },
    );
    expect(
      GetDashboardSnapshotResponseSchema.parse(await dashboardStillIntactRes.json()),
    ).toEqual(dashboardBefore);
  });

  it("aplica límite de 10 MB en POST /api/backup/preview y /import (acepta > 1 MB, rechaza > 10 MB con 413) manteniendo 1 MB en el resto de /api/*", async () => {
    const emptyBackup: BackupFileDto = {
      schemaVersion: 1,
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
      },
    };

    // Payload JSON válido de ~1.2 MB (mediante espacios en blanco válidos en JSON)
    const largeValidJson =
      JSON.stringify(emptyBackup) + " ".repeat(ONE_MEGABYTE + 200_000);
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

    // Payload > 10 MB rechazado con 413 PAYLOAD_TOO_LARGE en preview e import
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

    // Otra ruta /api/* mantiene estrictamente el límite global de 1 MB
    const settingsOver1Mb = await app.request("/api/settings", {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ anomalyAlertsEnabled: true }) +
        " ".repeat(ONE_MEGABYTE + 128),
    });
    expect(settingsOver1Mb.status).toBe(413);
    expect(ApiErrorSchema.parse(await settingsOver1Mb.json()).code).toBe(
      "PAYLOAD_TOO_LARGE",
    );

    // Métodos distintos de POST en /api/backup/preview no saltan el límite global de 1 MB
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
