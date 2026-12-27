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
  InstrumentComparisonResponseSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

describe("Rutas HTTP /api/instruments Rentabilidades Anuales y Comparador (S27)", () => {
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

  it("exige sesión (401) en GET /comparison y CSRF (403) en PUT/DELETE de rentabilidades anuales (S27)", async () => {
    const unauthComparison = await app.request("/api/instruments/comparison", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(unauthComparison.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthComparison.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const noCsrfByYear = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          year: 2026,
          entries: [
            {
              instrumentId: "11111111-1111-4111-8111-111111111111",
              returnBps: 500,
            },
          ],
        }),
      },
    );
    expect(noCsrfByYear.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfByYear.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfByInstrument = await app.request(
      "/api/instruments/11111111-1111-4111-8111-111111111111/annual-returns",
      {
        method: "PUT",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entries: [{ year: 2026, returnBps: 500 }],
          deletions: [],
        }),
      },
    );
    expect(noCsrfByInstrument.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfByInstrument.json()).code).toBe(
      "FORBIDDEN",
    );

    const noCsrfDeleteYear = await app.request(
      "/api/instruments/11111111-1111-4111-8111-111111111111/annual-returns/2025",
      {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      },
    );
    expect(noCsrfDeleteYear.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrfDeleteYear.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("flujo completo S27: PUT /:id/annual-returns, PUT /annual-returns/by-year (atómico), DELETE /:id/annual-returns/:year y GET /comparison", async () => {
    // 1. GET /comparison en frío garantiza MSCI World 2001–2025 sin colisionar con /:id
    const initialCompRes = await app.request("/api/instruments/comparison", {
      headers: authHeaders(),
    });
    expect(initialCompRes.status).toBe(200);
    const initialComp = InstrumentComparisonResponseSchema.parse(
      await initialCompRes.json(),
    );
    expect(initialComp.availableMinYear).toBe(2001);
    expect(initialComp.availableMaxYear).toBe(2025);
    expect(initialComp.years).toHaveLength(25);
    expect(initialComp.rows).toHaveLength(1);
    const msciId = initialComp.rows[0]?.instrument.id ?? "";

    // Crear vehículo y fondo vinculado para comparar
    const fidelityVeh = VehicleDtoSchema.parse(
      await (
        await app.request("/api/vehicles", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Fidelity MSCI World Index",
            isinOrTicker: "IE00BYX5NX33",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 0,
            startMonth: "2026-01",
          }),
        })
      ).json(),
    );
    const createRes = await app.request("/api/instruments", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Fidelity MSCI World Index",
        isinOrTicker: "IE00BYX5NX33",
        type: "fund",
        linkedVehicleId: fidelityVeh.id,
      }),
    });
    expect(createRes.status).toBe(201);
    const fund = AnalysisInstrumentDtoSchema.parse(await createRes.json());

    // 2. PUT /:id/annual-returns (200, 400 y 404)
    const putFundRes = await app.request(
      `/api/instruments/${fund.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [
            { year: 2023, returnBps: 1948 },
            { year: 2024, returnBps: 2641 },
            { year: 2025, returnBps: 662 },
          ],
          deletions: [],
        }),
      },
    );
    expect(putFundRes.status).toBe(200);
    expect(
      UpsertAnnualReturnsResponseSchema.parse(await putFundRes.json()),
    ).toEqual({
      instrumentId: fund.id,
      upsertedCount: 3,
      deletedCount: 0,
    });

    const invalidPutEmpty = await app.request(
      `/api/instruments/${fund.id}/annual-returns`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ entries: [], deletions: [] }),
      },
    );
    expect(invalidPutEmpty.status).toBe(400);
    const invalidPutText = await invalidPutEmpty.text();
    expect(invalidPutText).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(invalidPutText)).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundPut = await app.request(
      "/api/instruments/99999999-9999-4999-8999-999999999999/annual-returns",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          entries: [{ year: 2025, returnBps: 500 }],
          deletions: [],
        }),
      },
    );
    expect(notFoundPut.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundPut.json()).code).toBe(
      "NOT_FOUND",
    );

    // 3. PUT /annual-returns/by-year -> 404 atómico si falta un instrumentId (cero escrituras parciales)
    const missingBatchRes = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: msciId, returnBps: 1120 },
            {
              instrumentId: "99999999-9999-4999-8999-999999999999",
              returnBps: 900,
            },
          ],
        }),
      },
    );
    expect(missingBatchRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await missingBatchRes.json()).code).toBe(
      "NOT_FOUND",
    );

    // Confirmar que 2026 no se escribió en MSCI World
    const compAfterFailedBatch = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison?fromYear=2025", {
          headers: authHeaders(),
        })
      ).json(),
    );
    expect(compAfterFailedBatch.availableMaxYear).toBe(2025);

    // PUT /annual-returns/by-year válido (200)
    const okBatchRes = await app.request(
      "/api/instruments/annual-returns/by-year",
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          year: 2026,
          entries: [
            { instrumentId: msciId, returnBps: 1120 },
            { instrumentId: fund.id, returnBps: 1095 },
          ],
        }),
      },
    );
    expect(okBatchRes.status).toBe(200);
    expect(
      UpsertAnnualReturnsByYearResponseSchema.parse(await okBatchRes.json()),
    ).toEqual({
      year: 2026,
      upsertedCount: 2,
    });

    // 4. DELETE /:id/annual-returns/:year (400 año inválido, 404 inexistente, 204 éxito)
    const invalidYearDel = await app.request(
      `/api/instruments/${fund.id}/annual-returns/abc`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(invalidYearDel.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidYearDel.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const notFoundYearDel = await app.request(
      `/api/instruments/${fund.id}/annual-returns/2020`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(notFoundYearDel.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundYearDel.json()).code).toBe(
      "NOT_FOUND",
    );

    const okDeleteRes = await app.request(
      `/api/instruments/${fund.id}/annual-returns/2024`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(okDeleteRes.status).toBe(204);
    expect(await okDeleteRes.text()).toBe("");

    // 5. GET /comparison con filtros (fromYear, toYear, onlyCommonYears) y hueco N/D en 2024
    const invalidRangeRes = await app.request(
      "/api/instruments/comparison?fromYear=2026&toYear=2023",
      { headers: authHeaders() },
    );
    expect(invalidRangeRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await invalidRangeRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const compCommonRes = await app.request(
      "/api/instruments/comparison?fromYear=2023&toYear=2026&onlyCommonYears=true",
      { headers: authHeaders() },
    );
    expect(compCommonRes.status).toBe(200);
    const compCommon = InstrumentComparisonResponseSchema.parse(
      await compCommonRes.json(),
    );
    expect(compCommon.years).toEqual([2023, 2024, 2025, 2026]);
    expect(compCommon.onlyCommonYears).toBe(true);
    expect(compCommon.commonYearsCount).toBe(3); // 2023, 2025, 2026 (2024 es N/D en fund)
    expect(compCommon.rows[1]?.cellsByYear["2024"]).toEqual({
      year: 2024,
      returnBps: null,
      origin: "missing",
      source: null,
    });
    expect(compCommon.rows[1]?.base100ByYear["2024"]).toBeNull();
    expect(compCommon.rows[0]?.summary.yearsWithData).toBe(3);
    expect(compCommon.rows[1]?.summary.yearsWithData).toBe(3);
  });

  it("aislamiento patrimonial absoluto S27: cargas anuales batch, borrados y /comparison no alteran /api/dashboard ni /api/portfolio", async () => {
    const demoRes = await app.request("/api/settings/demo-data", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmOverwrite: true }),
    });
    expect(demoRes.status).toBe(200);

    const dashboardBefore = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioBefore = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();

    const compInit = InstrumentComparisonResponseSchema.parse(
      await (
        await app.request("/api/instruments/comparison", {
          headers: authHeaders(),
        })
      ).json(),
    );
    const msciId = compInit.rows[0]?.instrument.id ?? "";

    const createdFund = AnalysisInstrumentDtoSchema.parse(
      await (
        await app.request("/api/instruments", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            name: "Índice Aislado S27",
            type: "index",
          }),
        })
      ).json(),
    );

    await app.request(`/api/instruments/${createdFund.id}/annual-returns`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        entries: [{ year: 2025, returnBps: 1450 }],
        deletions: [],
      }),
    });

    await app.request("/api/instruments/annual-returns/by-year", {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        entries: [
          { instrumentId: msciId, returnBps: 980 },
          { instrumentId: createdFund.id, returnBps: 1020 },
        ],
      }),
    });

    await app.request(
      `/api/instruments/${createdFund.id}/annual-returns/2025`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );

    await app.request(
      "/api/instruments/comparison?fromYear=2020&toYear=2026&onlyCommonYears=true",
      { headers: authHeaders() },
    );

    const dashboardAfter = await (
      await app.request("/api/dashboard?range=6m", { headers: authHeaders() })
    ).json();
    const portfolioAfter = await (
      await app.request("/api/portfolio?range=6m", { headers: authHeaders() })
    ).json();

    expect(dashboardAfter).toEqual(dashboardBefore);
    expect(portfolioAfter).toEqual(portfolioBefore);
  });
});
