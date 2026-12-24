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
  BackupFileV5Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
  type BackupFileV1Dto,
  type BackupFileV2Dto,
  type BackupFileV3Dto,
  type BackupFileV4Dto,
  type BackupFileV5Dto,
} from "@/shared/contracts/backup.contract";
import { BucketsOverviewResponseSchema } from "@/shared/contracts/buckets.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";
import {
  InstrumentComparisonResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  ListWatchlistInstrumentsResponseSchema,
  WatchlistComparisonResponseSchema,
} from "@/shared/contracts/watchlist.contract";

const ONE_MEGABYTE = 1024 * 1024;
const TEN_MEGABYTES = 10 * 1024 * 1024;

describe("Rutas HTTP de Previsualización e Importación Backup v1/v2/v3/v4 (S39)", () => {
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

  it("POST /api/backup/preview valida v5 y v1/v2/v3/v4 retrocompatibles, rechaza v6, URLs no-https y FKs rotas sin modificar BD, y devuelve 400 si el cuerpo no es JSON", async () => {
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const exportRes = await app.request("/api/backup/export", {
      headers: authHeaders(),
    });
    const exportedV5 = BackupFileV5Schema.parse(await exportRes.json());

    // 1. Preview válido v5
    const validV5Res = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV5),
    });
    expect(validV5Res.status).toBe(200);
    const validV5Preview = PreviewBackupImportResponseSchema.parse(
      await validV5Res.json(),
    );
    expect(validV5Preview.isValid).toBe(true);
    expect(validV5Preview.schemaVersion).toBe(5);
    expect(validV5Preview.incomingCounts).toEqual(validV5Preview.currentCounts);
    expect(validV5Preview.incomingCounts?.analysisInstruments).toBe(4);
    expect(validV5Preview.incomingCounts?.watchlistInstruments).toBe(5);
    expect(validV5Preview.incomingCounts?.watchlistLinks).toBe(7);
    expect(validV5Preview.incomingCounts?.watchlistTags).toBe(9);
    expect(validV5Preview.incomingCounts?.watchlistAnnualReturns).toBe(49);
    expect(validV5Preview.incomingCounts?.watchlistMonthlyReturns).toBe(33);
    expect(validV5Preview.incomingCounts?.bucketTargets).toBe(4);
    expect(validV5Preview.errors).toEqual([]);

    // 1b. Preview válido v4 retrocompatible (sin yahooTicker)
    const v4Data = {
      ...exportedV5.data,
      vehicles: exportedV5.data.vehicles.map(
        ({ yahooTicker: _yt, ...rest }) => rest,
      ),
      analysisInstruments: exportedV5.data.analysisInstruments.map(
        ({ yahooTicker: _yt, ...rest }) => rest,
      ),
      watchlistInstruments: exportedV5.data.watchlistInstruments.map(
        ({ yahooTicker: _yt, ...rest }) => rest,
      ),
    };
    const exportedV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: exportedV5.exportedAt,
      appVersion: exportedV5.appVersion,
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

    // 5. Preview inválido por schemaVersion=6
    const invalidVersionRes = await app.request("/api/backup/preview", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...exportedV5, schemaVersion: 6 }),
    });
    expect(invalidVersionRes.status).toBe(200);
    const invalidVersion = PreviewBackupImportResponseSchema.parse(
      await invalidVersionRes.json(),
    );
    expect(invalidVersion.isValid).toBe(false);
    expect(invalidVersion.schemaVersion).toBe(6);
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

  it("POST /api/backup/import ejecuta round-trip HTTP v4, soporta v1/v2/v3 retrocompatibles y rechaza FK rota con 400 sin alterar datos existentes", async () => {
    // 1. Cargar demo, capturar Dashboard, Cubos, Análisis y Watchlist, exportar v4
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders(),
    });
    const dashboardBefore = GetDashboardSnapshotResponseSchema.parse(
      await (
        await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
      ).json(),
    );
    const bucketsBefore = BucketsOverviewResponseSchema.parse(
      await (
        await app.request("/api/buckets", { headers: authHeaders() })
      ).json(),
    );
    const comparisonBefore = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison", {
          headers: authHeaders(),
        })
      ).json(),
    );
    const wlComparisonBefore = WatchlistComparisonResponseSchema.parse(
      await (
        await app.request("/api/watchlist/comparison", {
          headers: authHeaders(),
        })
      ).json(),
    );

    const exportedV5 = BackupFileV5Schema.parse(
      await (
        await app.request("/api/backup/export", { headers: authHeaders() })
      ).json(),
    );
    const exportedV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: exportedV5.exportedAt,
      appVersion: exportedV5.appVersion,
      data: {
        ...exportedV5.data,
        vehicles: exportedV5.data.vehicles.map(
          ({ yahooTicker: _yt, ...rest }) => rest,
        ),
        analysisInstruments: exportedV5.data.analysisInstruments.map(
          ({ yahooTicker: _yt, ...rest }) => rest,
        ),
        watchlistInstruments: exportedV5.data.watchlistInstruments.map(
          ({ yahooTicker: _yt, ...rest }) => rest,
        ),
      },
    };

    // 2. Resetear BD -> Dashboard vacío y solo MSCI World en Análisis y Watchlist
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
    const wlAfterReset = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: authHeaders() })
      ).json(),
    );
    expect(wlAfterReset.instruments).toHaveLength(1);
    expect(wlAfterReset.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );

    // 3. Importar v5 -> 200 y restauración exacta de Dashboard + Cubos + Análisis + Watchlist + yahooTicker
    const importV5Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV5),
    });
    expect(importV5Res.status).toBe(200);
    expect(ImportBackupResponseSchema.parse(await importV5Res.json())).toEqual({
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
        watchlistInstruments: 5,
        watchlistLinks: 7,
        watchlistTags: 9,
        watchlistAnnualReturns: 49,
        watchlistMonthlyReturns: 33,
        bucketTargets: 4,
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
      BucketsOverviewResponseSchema.parse(
        await (
          await app.request("/api/buckets", { headers: authHeaders() })
        ).json(),
      ),
    ).toEqual(bucketsBefore);
    expect(
      InstrumentComparisonResponseSchema.parse(
        await (
          await app.request("/api/instruments/comparison", {
            headers: authHeaders(),
          })
        ).json(),
      ),
    ).toEqual(comparisonBefore);
    expect(
      WatchlistComparisonResponseSchema.parse(
        await (
          await app.request("/api/watchlist/comparison", {
            headers: authHeaders(),
          })
        ).json(),
      ),
    ).toEqual(wlComparisonBefore);

    // 4. Intentar importar v4 con FK rota -> 400 VALIDATION_ERROR y datos intactos
    const firstFlow = exportedV4.data.monthlyFlows[0];
    if (!firstFlow) {
      return;
    }
    const invalidImportRes = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...exportedV4,
        data: {
          ...exportedV4.data,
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

    // 4b. Importar v4 retrocompatible -> 200 y yahooTicker hidratado a null
    const importV4Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV4),
    });
    expect(importV4Res.status).toBe(200);
    const exportedAfterV4 = BackupFileV5Schema.parse(
      await (
        await app.request("/api/backup/export", { headers: authHeaders() })
      ).json(),
    );
    expect(
      exportedAfterV4.data.vehicles.every((v) => v.yahooTicker === null),
    ).toBe(true);
    expect(
      exportedAfterV4.data.analysisInstruments.every(
        (i) => i.yahooTicker === null,
      ),
    ).toBe(true);
    expect(
      exportedAfterV4.data.watchlistInstruments.every(
        (i) => i.yahooTicker === null,
      ),
    ).toBe(true);

    // 5. Importar backup v3 retrocompatible -> 200, activos sin cubo/KID y defaults en /api/buckets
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
    const importV3Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV3),
    });
    expect(importV3Res.status).toBe(200);
    const bucketsAfterV3 = BucketsOverviewResponseSchema.parse(
      await (
        await app.request("/api/buckets", { headers: authHeaders() })
      ).json(),
    );
    expect(bucketsAfterV3.hasCustomTargets).toBe(false);
    expect(bucketsAfterV3.unassigned.assetsCount).toBe(7);

    // 6. Importar backup v2 retrocompatible -> 200, mantiene Análisis y deja solo MSCI World en Watchlist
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
    const importV2Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV2),
    });
    expect(importV2Res.status).toBe(200);
    const wlAfterV2 = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: authHeaders() })
      ).json(),
    );
    expect(wlAfterV2.instruments).toHaveLength(1);
    expect(wlAfterV2.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(wlAfterV2.instruments[0]?.annualYearsCount).toBe(25);

    // 7. Importar backup v1 retrocompatible -> 200 y deja solo MSCI World en Análisis y Watchlist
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
