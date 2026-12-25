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
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  CsvImportApplyResponseSchema,
  CsvImportPreviewResponseSchema,
  InstrumentComparisonResponseSchema,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";
import {
  CopyWatchlistToAnalysisResponseSchema,
  ListWatchlistInstrumentsResponseSchema,
  WatchlistComparisonResponseSchema,
  WatchlistDetailResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

describe("Rutas HTTP /api/watchlist Mensuales, CSV y Copia a Análisis (Spec 15 — S35)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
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

  it("expone endpoints mensuales, CSV (Yahoo/Investing), detalle Regla 2B y copia atómica a Análisis con seguridad OWASP (Spec 15 — S35)", async () => {
    const fakeId = "00000000-0000-4000-8000-000000000000";

    // OWASP: 401 sin cookie y 403 sin CSRF X-Cierre-Client en las nuevas rutas
    const unauthDetail = await app.request(`/api/watchlist/${fakeId}/detail`, {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthDetail.status).toBe(401);

    const noCsrfCopy = await app.request(
      `/api/watchlist/${fakeId}/copy-to-analysis`,
      {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ targetVehicleId: fakeId }),
      },
    );
    expect(noCsrfCopy.status).toBe(403);

    const noCsrfMonthly = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns`,
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entries: [{ yearMonth: "2025-01", closePrice: "100", returnBps: null }],
        }),
      },
    );
    expect(noCsrfMonthly.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfMonthly.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDeleteMonthly = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns/2025-01`,
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfDeleteMonthly.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfDeleteMonthly.json()).code).toBe(
      "FORBIDDEN",
    );

    for (const csvPath of [
      `/api/watchlist/${fakeId}/import-csv/preview`,
      `/api/watchlist/${fakeId}/import-csv/apply`,
    ]) {
      const noCsrfCsv = await app.request(csvPath, {
        method: "POST",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: "Date,Adj Close\n2025-01-01,100",
        }),
      });
      expect(noCsrfCsv.status).toBe(403);
      expect(ApiErrorSchema.parse(await noCsrfCsv.json()).code).toBe(
        "FORBIDDEN",
      );
    }

    // Validación HTTP 400 (ApiErrorSchema) para yearMonth y targetVehicleId inválidos
    const invalidYmDeleteRes = await app.request(
      `/api/watchlist/${fakeId}/monthly-returns/2025-13`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(invalidYmDeleteRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidYmDeleteRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const invalidTargetCopyRes = await app.request(
      `/api/watchlist/${fakeId}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: "no-es-uuid" }),
      },
    );
    expect(invalidTargetCopyRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidTargetCopyRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    // Crear vehículo en Cartera + instrumento en Watchlist
    const vehicleRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "iShares Core MSCI World Cartera",
        isinOrTicker: "IE00B4L5Y983",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 0,
        startMonth: "2024-01",
      }),
    });
    expect(vehicleRes.status).toBe(201);
    const vehicle = VehicleDtoSchema.parse(await vehicleRes.json());

    const createWlRes = await app.request("/api/watchlist", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "iShares Core MSCI World Watchlist",
        isin: "IE00B4L5Y983",
        ticker: "IWDA.AS",
        type: "etf",
        tags: ["Core"],
      }),
    });
    expect(createWlRes.status).toBe(201);
    const wl = WatchlistInstrumentDtoSchema.parse(await createWlRes.json());

    // PUT /:id/monthly-returns
    const putMonthlyRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [
            { yearMonth: "2024-12", closePrice: "100.000", returnBps: null },
            { yearMonth: "2025-01", closePrice: "102.000", returnBps: null },
          ],
          deletions: [],
        }),
      },
    );
    expect(putMonthlyRes.status).toBe(200);
    expect(UpsertMonthlyReturnsResponseSchema.parse(await putMonthlyRes.json())).toEqual({
      instrumentId: wl.id,
      upsertedCount: 2,
      deletedCount: 0,
    });

    // DELETE /:id/monthly-returns/:yearMonth
    const delMonthlyRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns/2025-01`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delMonthlyRes.status).toBe(204);

    const delMissingRes = await app.request(
      `/api/watchlist/${wl.id}/monthly-returns/2025-01`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delMissingRes.status).toBe(404);

    // POST /:id/import-csv/preview + apply (Yahoo Finance Adj Close 12 meses 2025)
    const yahooLines = [
      "Date,Open,High,Low,Close,Adj Close,Volume",
      "2024-12-01,100,101,99,99.5,100.000000,1000",
      "2025-01-01,100,102,99,100.5,101.000000,1000",
      "2025-02-01,101,103,100,101.5,102.010000,1000",
      "2025-03-01,102,104,101,102.5,103.030100,1000",
      "2025-04-01,103,105,102,103.5,104.060401,1000",
      "2025-05-01,104,106,103,104.5,105.101005,1000",
      "2025-06-01,105,107,104,105.5,106.152015,1000",
      "2025-07-01,106,108,105,106.5,107.213535,1000",
      "2025-08-01,107,109,106,107.5,108.285670,1000",
      "2025-09-01,108,110,107,108.5,109.368527,1000",
      "2025-10-01,109,111,108,109.5,110.462212,1000",
      "2025-11-01,110,112,109,110.5,111.566834,1000",
      "2025-12-01,111,113,110,111.5,112.682502,1000",
    ].join("\n");

    const previewRes = await app.request(
      `/api/watchlist/${wl.id}/import-csv/preview`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: yahooLines,
        }),
      },
    );
    expect(previewRes.status).toBe(200);
    const previewBody = CsvImportPreviewResponseSchema.parse(
      await previewRes.json(),
    );
    expect(previewBody.isValid).toBe(true);
    expect(previewBody.detectedGranularity).toBe("monthly");
    expect(previewBody.overwriteCount).toBe(1); // 2024-12 ya existía
    expect(previewBody.newCount).toBe(12);

    const applyRes = await app.request(
      `/api/watchlist/${wl.id}/import-csv/apply`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: yahooLines,
        }),
      },
    );
    expect(applyRes.status).toBe(200);
    expect(CsvImportApplyResponseSchema.parse(await applyRes.json())).toEqual({
      importedCount: 13,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      granularity: "monthly",
    });

    // GET /:id/detail?year=2025 -> Regla 2B compuesto 12m = +1268 bps
    const detailRes = await app.request(
      `/api/watchlist/${wl.id}/detail?year=2025`,
      { headers: authHeaders() },
    );
    expect(detailRes.status).toBe(200);
    const detail = WatchlistDetailResponseSchema.parse(await detailRes.json());
    expect(detail.selectedYear).toBe(2025);
    expect(detail.instrument.monthlyRecordsCount).toBe(13);
    const row2025 = detail.yearRows.find((r) => r.year === 2025);
    expect(row2025?.annualOrigin).toBe("computed_monthly");
    expect(row2025?.effectiveAnnualReturnBps).toBe(1268);

    // GET /api/watchlist/comparison refleja Regla 2B (+1268 bps)
    const compRes = await app.request(
      "/api/watchlist/comparison?fromYear=2025&toYear=2025",
      { headers: authHeaders() },
    );
    expect(compRes.status).toBe(200);
    const comp = WatchlistComparisonResponseSchema.parse(await compRes.json());
    const wlCompRow = comp.rows.find((r) => r.instrument.id === wl.id);
    expect(wlCompRow?.cellsByYear["2025"]?.returnBps).toBe(1268);
    expect(wlCompRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    // POST /:id/copy-to-analysis sobre MSCI World -> 409 CONFLICT
    const listBefore = ListWatchlistInstrumentsResponseSchema.parse(
      await (await app.request("/api/watchlist", { headers: authHeaders() })).json(),
    );
    const msci = listBefore.instruments.find((i) => i.isBenchmark);
    const copyBenchmarkRes = await app.request(
      `/api/watchlist/${msci?.id ?? ""}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: vehicle.id }),
      },
    );
    expect(copyBenchmarkRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await copyBenchmarkRes.json()).code).toBe(
      "CONFLICT",
    );

    // POST /:id/copy-to-analysis con vehículo inexistente -> 404
    const copyMissingVehicleRes = await app.request(
      `/api/watchlist/${wl.id}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ targetVehicleId: fakeId }),
      },
    );
    expect(copyMissingVehicleRes.status).toBe(404);

    // POST /:id/copy-to-analysis válido -> 200, aparece en /api/instruments/comparison y sigue en /api/watchlist
    const copyOkRes = await app.request(
      `/api/watchlist/${wl.id}/copy-to-analysis`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          targetVehicleId: vehicle.id,
          conflictPolicy: "overwrite_conflicts",
          linkVehicle: true,
        }),
      },
    );
    expect(copyOkRes.status).toBe(200);
    const copyBody = CopyWatchlistToAnalysisResponseSchema.parse(
      await copyOkRes.json(),
    );
    expect(copyBody.analysisInstrumentCreated).toBe(true);
    expect(copyBody.monthlyCopiedCount).toBe(13);

    const analysisCompRes = await app.request(
      "/api/instruments/comparison?fromYear=2025&toYear=2025",
      { headers: authHeaders() },
    );
    expect(analysisCompRes.status).toBe(200);
    const analysisComp = InstrumentComparisonResponseSchema.parse(
      await analysisCompRes.json(),
    );
    const copiedRow = analysisComp.rows.find(
      (r) => r.instrument.id === copyBody.analysisInstrumentId,
    );
    expect(copiedRow?.cellsByYear["2025"]?.returnBps).toBe(1268);
    expect(copiedRow?.cellsByYear["2025"]?.origin).toBe("computed_monthly");

    // El instrumento permanece intacto en Watchlist con linkedVehicleId actualizado
    const detailAfterCopyRes = await app.request(
      `/api/watchlist/${wl.id}/detail?year=2025`,
      { headers: authHeaders() },
    );
    expect(detailAfterCopyRes.status).toBe(200);
    const detailAfterCopy = WatchlistDetailResponseSchema.parse(
      await detailAfterCopyRes.json(),
    );
    expect(detailAfterCopy.instrument.linkedVehicleId).toBe(vehicle.id);
    expect(detailAfterCopy.instrument.monthlyRecordsCount).toBe(13);
  });
});
