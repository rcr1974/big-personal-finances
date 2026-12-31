import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  TEST_SESSION_TOKEN,
  authHeadersWithToken,
  extractSessionToken,
} from "@/infrastructure/http/__tests__/test-auth";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  BackupFileV11Schema,
  ImportBackupResponseSchema,
  type BackupFileV1Dto,
  type BackupFileV2Dto,
  type BackupFileV3Dto,
  type BackupFileV4Dto,
} from "@/shared/contracts/backup.contract";
import { BucketsOverviewResponseSchema } from "@/shared/contracts/buckets.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { GetDashboardSnapshotResponseSchema } from "@/shared/contracts/dashboard.contract";
import {
  InstrumentComparisonResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { EvaluateStressTestResponseSchema } from "@/shared/contracts/stress-test.contract";
import {
  ListWatchlistInstrumentsResponseSchema,
  WatchlistComparisonResponseSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Rutas HTTP de Importación Backup v1–v5 y Round-Trip (S39)", () => {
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

  it("POST /api/backup/import ejecuta round-trip HTTP v4, soporta v1/v2/v3 retrocompatibles y rechaza FK rota con 400 sin alterar datos existentes", async () => {
    let activeToken = TEST_SESSION_TOKEN;
    const headers = (extra?: Record<string, string>) =>
      authHeadersWithToken(activeToken, extra);

    // 1. Cargar demo, capturar Dashboard, Cubos, Análisis y Watchlist, exportar v4
    await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: true }),
    });
    const dashboardBefore = GetDashboardSnapshotResponseSchema.parse(
      await (
        await app.request("/api/dashboard?range=6m", { headers: headers() })
      ).json(),
    );
    const bucketsBefore = BucketsOverviewResponseSchema.parse(
      await (
        await app.request("/api/buckets", { headers: headers() })
      ).json(),
    );
    const comparisonBefore = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison", {
          headers: headers(),
        })
      ).json(),
    );
    const wlComparisonBefore = WatchlistComparisonResponseSchema.parse(
      await (
        await app.request("/api/watchlist/comparison", {
          headers: headers(),
        })
      ).json(),
    );
    const stressTestBefore = EvaluateStressTestResponseSchema.parse(
      await (
        await app.request("/api/stress-test/evaluate", {
          method: "POST",
          headers: headers({ "Content-Type": "application/json" }),
          body: JSON.stringify({}),
        })
      ).json(),
    );

    const exportedV9 = BackupFileV11Schema.parse(
      await (
        await app.request("/api/backup/export", { headers: headers() })
      ).json(),
    );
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
    const exportedV4: BackupFileV4Dto = {
      schemaVersion: 4,
      exportedAt: exportedV9.exportedAt,
      appVersion: exportedV9.appVersion,
      data: {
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
      },
    };

    // 2. Resetear BD -> rota cookie de sesión, Dashboard vacío y solo MSCI World en Análisis y Watchlist
    const resetRes = await app.request("/api/settings/reset", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmation: "BORRAR" }),
    });
    expect(resetRes.status).toBe(200);
    const tokenAfterReset = extractSessionToken(resetRes);
    expect(tokenAfterReset).toBeDefined();
    expect(tokenAfterReset).not.toBe(activeToken);
    activeToken = tokenAfterReset ?? activeToken;
    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: headers(),
          })
        ).json(),
      ).hasData,
    ).toBe(false);
    const instrumentsAfterReset = ListAnalysisInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/instruments", { headers: headers() })
      ).json(),
    );
    expect(instrumentsAfterReset.instruments).toHaveLength(1);
    expect(instrumentsAfterReset.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    const wlAfterReset = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: headers() })
      ).json(),
    );
    expect(wlAfterReset.instruments).toHaveLength(1);
    expect(wlAfterReset.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );

    // 3. Importar v9 -> 200, rota cookie y restauración exacta
    const tokenBeforeImportV9 = activeToken;
    const importV9Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV9),
    });
    expect(importV9Res.status).toBe(200);
    const tokenAfterImportV9 = extractSessionToken(importV9Res);
    expect(tokenAfterImportV9).toBeDefined();
    expect(tokenAfterImportV9).not.toBe(tokenBeforeImportV9);
    // La cookie previa queda invalidada tras rotación (SEC-05)
    expect(
      (
        await app.request("/api/dashboard?range=6m", {
          headers: authHeadersWithToken(tokenBeforeImportV9),
        })
      ).status,
    ).toBe(401);
    activeToken = tokenAfterImportV9 ?? activeToken;
    expect(ImportBackupResponseSchema.parse(await importV9Res.json())).toEqual({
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
        instrumentXraySnapshots: 6,
        instrumentDividendSnapshots: 2,
        stressTestAssumptions: 2,
        stressTestCustomCrises: 1,
        catalogOptions: 9,
        retirementScenarios: 2,
        marketFundSheets: 3,
        marketFundMonthlyQuotes: 132,
      },
    });

    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: headers(),
          })
        ).json(),
      ),
    ).toEqual(dashboardBefore);
    expect(
      BucketsOverviewResponseSchema.parse(
        await (
          await app.request("/api/buckets", { headers: headers() })
        ).json(),
      ),
    ).toEqual(bucketsBefore);
    expect(
      EvaluateStressTestResponseSchema.parse(
        await (
          await app.request("/api/stress-test/evaluate", {
            method: "POST",
            headers: headers({ "Content-Type": "application/json" }),
            body: JSON.stringify({}),
          })
        ).json(),
      ),
    ).toEqual(stressTestBefore);
    expect(
      InstrumentComparisonResponseSchema.parse(
        await (
          await app.request("/api/instruments/comparison", {
            headers: headers(),
          })
        ).json(),
      ),
    ).toEqual(comparisonBefore);
    expect(
      WatchlistComparisonResponseSchema.parse(
        await (
          await app.request("/api/watchlist/comparison", {
            headers: headers(),
          })
        ).json(),
      ),
    ).toEqual(wlComparisonBefore);

    // 4. Intentar importar v4 con FK rota -> 400 VALIDATION_ERROR sin rotar cookie y datos intactos
    const firstFlow = exportedV4.data.monthlyFlows[0];
    if (!firstFlow) {
      return;
    }
    const invalidImportRes = await app.request("/api/backup/import", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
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
    expect(extractSessionToken(invalidImportRes)).toBeUndefined();
    const rawError = await invalidImportRes.text();
    expect(rawError).not.toContain("stack");
    const parsedError = ApiErrorSchema.parse(JSON.parse(rawError));
    expect(parsedError.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(parsedError.details?.errors)).toBe(true);

    expect(
      GetDashboardSnapshotResponseSchema.parse(
        await (
          await app.request("/api/dashboard?range=6m", {
            headers: headers(),
          })
        ).json(),
      ),
    ).toEqual(dashboardBefore);

    // 4b. Importar v4 retrocompatible -> 200 y yahooTicker hidratado a null
    const importV4Res = await app.request("/api/backup/import", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(exportedV4),
    });
    expect(importV4Res.status).toBe(200);
    activeToken = extractSessionToken(importV4Res) ?? activeToken;
    const exportedAfterV4 = BackupFileV11Schema.parse(
      await (
        await app.request("/api/backup/export", { headers: headers() })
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
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV3),
    });
    expect(importV3Res.status).toBe(200);
    activeToken = extractSessionToken(importV3Res) ?? activeToken;
    const bucketsAfterV3 = BucketsOverviewResponseSchema.parse(
      await (
        await app.request("/api/buckets", { headers: headers() })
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
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV2),
    });
    expect(importV2Res.status).toBe(200);
    activeToken = extractSessionToken(importV2Res) ?? activeToken;
    const wlAfterV2 = ListWatchlistInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/watchlist", { headers: headers() })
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
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(backupV1),
    });
    expect(importV1Res.status).toBe(200);
    activeToken = extractSessionToken(importV1Res) ?? activeToken;
    const instrumentsAfterV1 = ListAnalysisInstrumentsResponseSchema.parse(
      await (
        await app.request("/api/instruments", { headers: headers() })
      ).json(),
    );
    expect(instrumentsAfterV1.instruments).toHaveLength(1);
    expect(instrumentsAfterV1.instruments[0]?.benchmarkKey).toBe(
      MSCI_WORLD_BENCHMARK_KEY,
    );
    expect(instrumentsAfterV1.instruments[0]?.annualYearsCount).toBe(25);
  });
});
