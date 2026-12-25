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
  AnalysisInstrumentDtoSchema,
  CsvImportApplyResponseSchema,
  CsvImportPreviewResponseSchema,
  InstrumentComparisonResponseSchema,
  InstrumentDetailResponseSchema,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/instruments Mensuales, CSV y Detalle (S29)", () => {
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

  it("exige sesión (401) y CSRF X-Cierre-Client (403) con ApiErrorSchema en las 5 nuevas rutas mensuales y CSV (S29)", async () => {
    const fakeId = "00000000-0000-4000-8000-000000000000";
    const unauthHeaders = {
      Host: "127.0.0.1:3456",
      "Content-Type": "application/json",
      "X-Cierre-Client": "web",
    };

    const unauthRequests = [
      app.request(`/api/instruments/${fakeId}/detail`, {
        headers: { Host: "127.0.0.1:3456" },
      }),
      app.request(`/api/instruments/${fakeId}/monthly-returns`, {
        method: "PUT",
        headers: unauthHeaders,
        body: JSON.stringify({
          entries: [{ yearMonth: "2026-12", closePrice: "217.572", returnBps: -298 }],
          deletions: [],
        }),
      }),
      app.request(`/api/instruments/${fakeId}/monthly-returns/2026-12`, {
        method: "DELETE",
        headers: { Host: "127.0.0.1:3456", "X-Cierre-Client": "web" },
      }),
      app.request(`/api/instruments/${fakeId}/import-csv/preview`, {
        method: "POST",
        headers: unauthHeaders,
        body: JSON.stringify({ csvContent: "Año;% var.\n2025;+6,77%" }),
      }),
      app.request(`/api/instruments/${fakeId}/import-csv/apply`, {
        method: "POST",
        headers: unauthHeaders,
        body: JSON.stringify({
          granularity: "annual",
          csvContent: "Año;% var.\n2025;+6,77%",
        }),
      }),
    ];

    for (const reqPromise of unauthRequests) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(ApiErrorSchema.parse(body).code).toBe("UNAUTHORIZED");
      expect(JSON.stringify(body)).not.toContain("stack");
    }

    const noCsrfHeaders = {
      Host: "127.0.0.1:3456",
      Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      "Content-Type": "application/json",
    };

    const noCsrfRequests = [
      app.request(`/api/instruments/${fakeId}/monthly-returns`, {
        method: "PUT",
        headers: noCsrfHeaders,
        body: JSON.stringify({
          entries: [{ yearMonth: "2026-12", closePrice: "217.572", returnBps: -298 }],
          deletions: [],
        }),
      }),
      app.request(`/api/instruments/${fakeId}/monthly-returns/2026-12`, {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      }),
      app.request(`/api/instruments/${fakeId}/import-csv/preview`, {
        method: "POST",
        headers: noCsrfHeaders,
        body: JSON.stringify({ csvContent: "Año;% var.\n2025;+6,77%" }),
      }),
      app.request(`/api/instruments/${fakeId}/import-csv/apply`, {
        method: "POST",
        headers: noCsrfHeaders,
        body: JSON.stringify({
          granularity: "annual",
          csvContent: "Año;% var.\n2025;+6,77%",
        }),
      }),
    ];

    for (const reqPromise of noCsrfRequests) {
      const res = await reqPromise;
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(ApiErrorSchema.parse(body).code).toBe("FORBIDDEN");
      expect(JSON.stringify(body)).not.toContain("stack");
    }
  });

  it("flujo HTTP completo S29: PUT/DELETE monthly-returns, POST import-csv/preview y apply (Investing.com ES), GET detail y reflejo Regla 2B en comparison", async () => {
    const amundiVeh = VehicleDtoSchema.parse(
      await (
        await app.request("/api/vehicles", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Amundi MSCI World",
            isinOrTicker: "LU0996182563",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 0,
            startMonth: "2024-01",
          }),
        })
      ).json(),
    );
    const createdFund = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Amundi MSCI World",
            isinOrTicker: "LU0996182563",
            type: "fund",
            linkedVehicleId: amundiVeh.id,
          }),
        })
      ).json(),
    );

    // 1. PUT /monthly-returns (12 meses de 2024 a +1,00% c/u => compuesto 1268 bps)
    const putRes = await app.request(
      `/api/instruments/${createdFund.id}/monthly-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: Array.from({ length: 12 }, (_, idx) => ({
            yearMonth: `2024-${String(idx + 1).padStart(2, "0")}`,
            closePrice: null,
            returnBps: 100,
          })),
          deletions: [],
        }),
      },
    );
    expect(putRes.status).toBe(200);
    expect(UpsertMonthlyReturnsResponseSchema.parse(await putRes.json())).toEqual({
      instrumentId: createdFund.id,
      upsertedCount: 12,
      deletedCount: 0,
    });

    // 2. POST /import-csv/preview (Investing.com ES con 2 válidos + 1 N/D ignorado)
    const investingCsv = [
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
      '"Dic 2026","217,572","224,100","225,000","216,200","-2,98%"',
      '"Nov 2026","224,255","220,000","226,400","219,500","+1,93%"',
      '"Oct 2026","-","","","","N/D"',
    ].join("\n");

    const previewRes = await app.request(
      `/api/instruments/${createdFund.id}/import-csv/preview`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "auto",
          conflictPolicy: "overwrite_conflicts",
          csvContent: investingCsv,
        }),
      },
    );
    expect(previewRes.status).toBe(200);
    const previewBody = CsvImportPreviewResponseSchema.parse(
      await previewRes.json(),
    );
    expect(previewBody.isValid).toBe(true);
    expect(previewBody.detectedFormat).toBe("investing_monthly");
    expect(previewBody.detectedGranularity).toBe("monthly");
    expect(previewBody.validCount).toBe(2);
    expect(previewBody.newCount).toBe(2);
    expect(previewBody.ignoredEmptyCount).toBe(1);

    // 3. POST /import-csv/apply
    const applyRes = await app.request(
      `/api/instruments/${createdFund.id}/import-csv/apply`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: investingCsv,
        }),
      },
    );
    expect(applyRes.status).toBe(200);
    expect(CsvImportApplyResponseSchema.parse(await applyRes.json())).toEqual({
      importedCount: 2,
      skippedCount: 0,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    });

    // 4. GET /:id/detail?year=2026
    const detailRes = await app.request(
      `/api/instruments/${createdFund.id}/detail?year=2026`,
      { headers: authHeaders() },
    );
    expect(detailRes.status).toBe(200);
    const detail = InstrumentDetailResponseSchema.parse(await detailRes.json());
    expect(detail.instrument.monthlyRecordsCount).toBe(14);
    expect(detail.availableYears).toEqual([2026, 2024]);
    expect(detail.selectedYear).toBe(2026);
    expect(detail.selectedYearSeries[11]?.closePrice).toBe("217.572");
    expect(detail.selectedYearSeries[11]?.effectiveReturnBps).toBe(-298);
    expect(detail.yearRows.find((r) => r.year === 2024)?.annualOrigin).toBe(
      "computed_monthly",
    );
    expect(
      detail.yearRows.find((r) => r.year === 2024)?.effectiveAnnualReturnBps,
    ).toBe(1268);

    // 5. GET /comparison refleja 2024 computed_monthly (Regla 2B)
    const compRes = await app.request(
      "/api/instruments/comparison?fromYear=2024&toYear=2025",
      { headers: authHeaders() },
    );
    expect(compRes.status).toBe(200);
    const comp = InstrumentComparisonResponseSchema.parse(await compRes.json());
    const fundCompRow = comp.rows.find((r) => r.instrument.id === createdFund.id);
    expect(fundCompRow?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: 1268,
      origin: "computed_monthly",
      source: null,
    });

    // 6. DELETE /:id/monthly-returns/2026-12 -> 204 y luego 404 si se repite
    const delRes = await app.request(
      `/api/instruments/${createdFund.id}/monthly-returns/2026-12`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delRes.status).toBe(204);

    const delAgainRes = await app.request(
      `/api/instruments/${createdFund.id}/monthly-returns/2026-12`,
      { method: "DELETE", headers: authHeaders() },
    );
    expect(delAgainRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await delAgainRes.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("valida errores 400 VALIDATION_ERROR y 404 NOT_FOUND con ApiErrorSchema en rutas S29 y mantiene aislamiento patrimonial", async () => {
    const dashboardBefore = await (
      await app.request("/api/dashboard", { headers: authHeaders() })
    ).json();
    const portfolioBefore = await (
      await app.request("/api/portfolio", { headers: authHeaders() })
    ).json();

    const fund = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Índice Errores S29",
            type: "index",
          }),
        })
      ).json(),
    );

    const missingId = "00000000-0000-4000-8000-000000000000";

    // 400 VALIDATION_ERROR (UUID inválido, year inválido, yearMonth inválido, payload vacío, granularity auto en apply, CSV con error bloqueante)
    const badRequests: Array<() => Response | Promise<Response>> = [
      () =>
        app.request("/api/instruments/no-es-uuid/detail", {
          headers: authHeaders(),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/detail?year=1899`, {
          headers: authHeaders(),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/monthly-returns/2026-13`, {
          method: "DELETE",
          headers: authHeaders(),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/monthly-returns`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ entries: [], deletions: [] }),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/monthly-returns`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            entries: [{ yearMonth: "2026-01", closePrice: null, returnBps: null }],
            deletions: [],
          }),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/import-csv/apply`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            granularity: "auto",
            csvContent: "Año;% var.\n2025;+5,00%",
          }),
        }),
      () =>
        app.request(`/api/instruments/${fund.id}/import-csv/apply`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            granularity: "annual",
            csvContent: "Año;% var.\n2025;no-valido",
          }),
        }),
    ];

    for (const sendRequest of badRequests) {
      const res = await sendRequest();
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(ApiErrorSchema.parse(body).code).toBe("VALIDATION_ERROR");
      expect(JSON.stringify(body)).not.toContain("stack");
    }

    // 404 NOT_FOUND en las 4 rutas de detalle/mensual/CSV para instrumento inexistente
    const notFoundRequests: Array<() => Response | Promise<Response>> = [
      () =>
        app.request(`/api/instruments/${missingId}/detail`, {
          headers: authHeaders(),
        }),
      () =>
        app.request(`/api/instruments/${missingId}/monthly-returns`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            entries: [{ yearMonth: "2026-01", closePrice: "100.00", returnBps: null }],
            deletions: [],
          }),
        }),
      () =>
        app.request(`/api/instruments/${missingId}/import-csv/preview`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ csvContent: "Año;% var.\n2025;+5,00%" }),
        }),
      () =>
        app.request(`/api/instruments/${missingId}/import-csv/apply`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            granularity: "annual",
            csvContent: "Año;% var.\n2025;+5,00%",
          }),
        }),
    ];

    for (const sendRequest of notFoundRequests) {
      const res = await sendRequest();
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(ApiErrorSchema.parse(body).code).toBe("NOT_FOUND");
      expect(JSON.stringify(body)).not.toContain("stack");
    }

    // Importación CSV anual real + verificación de aislamiento patrimonial
    const annualApply = await app.request(
      `/api/instruments/${fund.id}/import-csv/apply`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          granularity: "annual",
          conflictPolicy: "overwrite_conflicts",
          csvContent: 'Año,% var.\n2025,"+10,15%"',
        }),
      },
    );
    expect(annualApply.status).toBe(200);
    expect(CsvImportApplyResponseSchema.parse(await annualApply.json())).toEqual({
      importedCount: 1,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      granularity: "annual",
    });

    const dashboardAfter = await (
      await app.request("/api/dashboard", { headers: authHeaders() })
    ).json();
    const portfolioAfter = await (
      await app.request("/api/portfolio", { headers: authHeaders() })
    ).json();
    expect(dashboardAfter).toEqual(dashboardBefore);
    expect(portfolioAfter).toEqual(portfolioBefore);
  });
});
