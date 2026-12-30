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
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";
import {
  GetInstrumentXRayResponseSchema,
  ListKnownXRayHoldingsResponseSchema,
  PreviewYahooXRayResponseSchema,
  RefreshInstrumentXRayBatchResponseSchema,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";

const LOCAL_USER_ID = "local-user";
const MISSING_UUID = "99999999-9999-4999-8999-999999999999";

function jsonAuthHeaders(): Record<string, string> {
  return {
    ...authHeaders(),
    "Content-Type": "application/json",
  };
}

describe("Rutas HTTP S78: Composición X-Ray Híbrida, Fuente Única por Vehículo, Vehículos Atómicos y OWASP", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-12-30T10:00:00.000Z");
    provider = new FakeMarketDataProvider();
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
    });
    app = createApp({ sessionToken: TEST_SESSION_TOKEN, container });
  });

  afterEach(async () => {
    await container.close();
  });

  it("Escenarios 1, 2 y 3: preview Yahoo solo lectura + POST/PATCH /api/vehicles atómicos con xrayComposition offline y rollback si Σ > 100%", async () => {
    // 1. Preview solo lectura (0 escrituras en BD)
    const previewRes = await app.request("/api/market-data/yahoo/xray/preview", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({ yahooTicker: "vwce.de" }),
    });
    expect(previewRes.status).toBe(200);
    const preview = PreviewYahooXRayResponseSchema.parse(
      await previewRes.json(),
    );
    expect(preview.yahooTicker).toBe("VWCE.DE");
    expect(preview.coverageStatus).toBe("full");
    expect(preview.topHoldings).toHaveLength(10);
    expect(
      await container.repositories.instrumentXraySnapshots.countByUser(
        LOCAL_USER_ID,
      ),
    ).toBe(0);

    const callsBeforeCreate = provider.summaryCalls.length;

    // 2. POST /api/vehicles atómico (híbrido Yahoo preview + 2 manuales, 0 llamadas de red extra)
    const createRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        name: "Vanguard FTSE All-World",
        isinOrTicker: "IE00BK5BQT80",
        yahooTicker: "VWCE.DE",
        type: "etf",
        institution: "DEGIRO",
        initialValueCents: 600_000,
        startMonth: "2026-01",
        xrayComposition: {
          topHoldings: [
            ...preview.topHoldings,
            {
              symbol: "ASML",
              name: "ASML Holding N.V.",
              weightBps: 115,
              source: "manual",
            },
            {
              symbol: "NOVO-B.CO",
              name: "Novo Nordisk A/S",
              weightBps: 108,
              source: "manual",
            },
          ],
          assetAllocation: preview.assetAllocation,
          assetAllocationSource: "yahoo",
          sectorWeights: preview.sectorWeights,
          sectorWeightsSource: "yahoo",
          valuation: preview.valuation,
          fetchedAt: preview.fetchedAt,
        },
      }),
    });
    expect(createRes.status).toBe(201);
    const createdVehicle = VehicleDtoSchema.parse(await createRes.json());
    expect(provider.summaryCalls.length).toBe(callsBeforeCreate);

    const getVehXray = await app.request(
      `/api/vehicles/${createdVehicle.id}/xray`,
      { headers: authHeaders() },
    );
    expect(getVehXray.status).toBe(200);
    const vehXray = GetInstrumentXRayResponseSchema.parse(
      await getVehXray.json(),
    );
    expect(vehXray.scope).toBe("vehicle");
    expect(vehXray.snapshot?.scope).toBe("vehicle");
    expect(vehXray.snapshot?.compositionOrigin).toBe("hybrid");
    expect(vehXray.snapshot?.topHoldings).toHaveLength(12);

    // 3. POST /api/vehicles 100% manual sin ticker (UCITS) y PATCH atómico con 100% este valor
    const ucitsCreate = await app.request("/api/vehicles", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        name: "ASML Directa",
        isinOrTicker: "NL0010273215",
        yahooTicker: null,
        type: "stock",
        institution: "IBKR",
        initialValueCents: 400_000,
        startMonth: "2026-01",
      }),
    });
    expect(ucitsCreate.status).toBe(201);
    const stockVeh = VehicleDtoSchema.parse(await ucitsCreate.json());

    const patchRes = await app.request(`/api/vehicles/${stockVeh.id}`, {
      method: "PATCH",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        xrayComposition: {
          topHoldings: [
            { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 10000 },
          ],
          assetAllocation: {
            stockBps: 10000,
            bondBps: null,
            cashBps: null,
            otherBps: null,
          },
          assetAllocationSource: "manual",
          sectorWeights: [{ sector: "technology", weightBps: 10000 }],
          sectorWeightsSource: "manual",
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const stockXrayRes = await app.request(`/api/vehicles/${stockVeh.id}/xray`, {
      headers: authHeaders(),
    });
    const stockXray = GetInstrumentXRayResponseSchema.parse(
      await stockXrayRes.json(),
    );
    expect(stockXray.snapshot?.compositionOrigin).toBe("manual");
    expect(stockXray.snapshot?.coverageStatus).toBe("full");
    expect(stockXray.snapshot?.fetchedAt).toBeNull();
    expect(stockXray.snapshot?.yahooTicker).toBeNull();

    // 4. POST /api/vehicles con Σ > 100% falla 400 y hace rollback (0 vehículos extra creados)
    const countBeforeFail =
      await container.repositories.vehicles.countByUser(LOCAL_USER_ID);
    const invalidCreate = await app.request("/api/vehicles", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        name: "Vehículo Inválido",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-01",
        xrayComposition: {
          topHoldings: [
            { symbol: "A", name: "Empresa A", weightBps: 6000 },
            { symbol: "B", name: "Empresa B", weightBps: 5000 },
          ],
        },
      }),
    });
    expect(invalidCreate.status).toBe(400);
    expect(
      await container.repositories.vehicles.countByUser(LOCAL_USER_ID),
    ).toBe(countBeforeFail);
  });

  it("Escenarios 4, 5, 6, 9 y 10: fuente única vehículo↔Análisis, fusión no destructiva refresh/batch, overflow, resetManual y known-holdings", async () => {
    // Vehículo creado antes de existir en Análisis (Escenario 10)
    const vehA = await container.useCases.vehicles.create.execute(LOCAL_USER_ID, {
      name: "VWCE Cartera",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 600_000,
      startMonth: "2026-01",
    });
    const vehB = await container.useCases.vehicles.create.execute(LOCAL_USER_ID, {
      name: "Fondo UCITS Manual",
      isinOrTicker: "ES0000000001",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 400_000,
      startMonth: "2026-01",
    });

    // Guardar composición manual en vehA (incluye override en MSFT + manuales que provocarán overflow > 100% al fusionar)
    const putVehA = await app.request(`/api/vehicles/${vehA.id}/xray`, {
      method: "PUT",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        topHoldings: [
          {
            symbol: "MSFT",
            name: "Microsoft Corp.",
            weightBps: 4500,
            source: "manual_override",
            yahooWeightBps: 370,
          },
          {
            symbol: "MAN1",
            name: "Posición Manual Grande",
            weightBps: 4500,
            source: "manual",
          },
        ],
        sectorWeights: [{ sector: "healthcare", weightBps: 2000 }],
        sectorWeightsSource: "manual",
      }),
    });
    expect(putVehA.status).toBe(200);

    // Dar de alta vehA y vehB en Análisis: heredan automáticamente el snapshot canónico del vehículo
    const aiA = await container.useCases.instruments.create.execute(
      LOCAL_USER_ID,
      {
        name: "VWCE Análisis",
        type: "etf",
        yahooTicker: "VWCE.DE",
        linkedVehicleId: vehA.id,
      },
    );
    const aiB = await container.useCases.instruments.create.execute(
      LOCAL_USER_ID,
      {
        name: "Fondo UCITS Análisis",
        type: "fund",
        yahooTicker: null,
        linkedVehicleId: vehB.id,
      },
    );

    // Editar vehB desde PUT /api/instruments/:id/xray (con "Apple" sin ticker) se refleja en GET /api/vehicles/:id/xray
    const putAiB = await app.request(`/api/instruments/${aiB.id}/xray`, {
      method: "PUT",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        topHoldings: [
          { symbol: null, name: "Apple", weightBps: 500, source: "manual" },
        ],
      }),
    });
    expect(putAiB.status).toBe(200);
    const readVehB = GetInstrumentXRayResponseSchema.parse(
      await (
        await app.request(`/api/vehicles/${vehB.id}/xray`, {
          headers: authHeaders(),
        })
      ).json(),
    );
    expect(readVehB.snapshot?.topHoldings[0]?.name).toBe("Apple");

    // Refresco individual scope="vehicle" con resetManual=false => fusiona sin borrar manuales/sectores y marca overflow
    const refreshVehA = await app.request("/api/market-data/yahoo/xray/refresh", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        scope: "vehicle",
        instrumentId: vehA.id,
        yahooTicker: "VWCE.DE",
        saveYahooTicker: false,
      }),
    });
    expect(refreshVehA.status).toBe(200);
    const mergedA = GetInstrumentXRayResponseSchema.parse(
      await refreshVehA.json(),
    );
    expect(mergedA.snapshot?.compositionOrigin).toBe("hybrid");
    expect(mergedA.snapshot?.hasWeightOverflow).toBe(true);
    expect(mergedA.snapshot?.sectorWeightsSource).toBe("manual");
    expect(mergedA.snapshot?.sectorWeights).toEqual([
      { sector: "healthcare", weightBps: 2000 },
    ]);
    const msftMerged = mergedA.snapshot?.topHoldings.find(
      (h) => h.symbol === "MSFT",
    );
    expect(msftMerged).toMatchObject({
      weightBps: 4500,
      source: "manual_override",
    });
    expect(msftMerged?.yahooWeightBps).not.toBeNull();

    // Refresco por lote sobre Análisis tampoco destruye manuales ni sectores
    const batchRes = await app.request(
      "/api/market-data/yahoo/xray/refresh-batch",
      {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
          scope: "analysis",
          items: [{ instrumentId: aiA.id, yahooTicker: "VWCE.DE" }],
          saveYahooTickers: false,
        }),
      },
    );
    expect(batchRes.status).toBe(200);
    expect(
      RefreshInstrumentXRayBatchResponseSchema.parse(await batchRes.json())
        .refreshedCount,
    ).toBe(1);

    const readAiA = GetInstrumentXRayResponseSchema.parse(
      await (
        await app.request(`/api/instruments/${aiA.id}/xray`, {
          headers: authHeaders(),
        })
      ).json(),
    );
    expect(
      readAiA.snapshot?.topHoldings.some((h) => h.symbol === "MAN1"),
    ).toBe(true);

    // Solapamiento en Análisis resuelve ambos snapshots scope="vehicle" y cruza "Apple" con "AAPL"
    const overlapRes = await app.request(
      "/api/instruments/xray-overlap?mode=portfolio_weighted",
      { headers: authHeaders() },
    );
    expect(overlapRes.status).toBe(200);
    const overlap = XRayOverlapResponseSchema.parse(await overlapRes.json());
    expect(overlap.coverageBps).toBe(10000);
    const appleOverlap = overlap.holdings.find((h) => h.canonicalKey === "AAPL");
    expect(appleOverlap?.instrumentsCount).toBe(2);
    expect(
      overlap.coveredInstruments.find((c) => c.instrumentId === aiA.id),
    ).toMatchObject({
      vehicleId: vehA.id,
      compositionOrigin: "hybrid",
      hasWeightOverflow: true,
    });

    // Catálogo local de posiciones conocidas (deduplicado)
    const knownRes = await app.request("/api/instruments/xray-known-holdings", {
      headers: authHeaders(),
    });
    expect(knownRes.status).toBe(200);
    const known = ListKnownXRayHoldingsResponseSchema.parse(
      await knownRes.json(),
    );
    expect(
      known.items.find((item) => item.symbol === "AAPL")?.instrumentsCount,
    ).toBe(2);

    // resetManual=true restablece completamente a datos puros de Yahoo
    const resetRes = await app.request("/api/market-data/yahoo/xray/refresh", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        scope: "vehicle",
        instrumentId: vehA.id,
        yahooTicker: "VWCE.DE",
        resetManual: true,
      }),
    });
    expect(resetRes.status).toBe(200);
    const resetDto = GetInstrumentXRayResponseSchema.parse(
      await resetRes.json(),
    );
    expect(resetDto.snapshot?.compositionOrigin).toBe("yahoo");
    expect(resetDto.snapshot?.hasWeightOverflow).toBe(false);
    expect(resetDto.snapshot?.sectorWeightsSource).toBe("yahoo");
  });

  it("Escenario 11 y guardrails OWASP: PUT /api/watchlist/:id/xray, CopyWatchlistToAnalysis canónico y 401/403/400/404", async () => {
    const vehicle = await container.useCases.vehicles.create.execute(
      LOCAL_USER_ID,
      {
        name: "Fondo Destino",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 200_000,
        startMonth: "2026-01",
      },
    );
    const wl = await container.useCases.watchlist.create.execute(LOCAL_USER_ID, {
      name: "Fondo Watchlist Manual",
      type: "fund",
    });

    const putWl = await app.request(`/api/watchlist/${wl.id}/xray`, {
      method: "PUT",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        topHoldings: [
          { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 650 },
        ],
        sectorWeights: [{ sector: "technology", weightBps: 4000 }],
        sectorWeightsSource: "manual",
      }),
    });
    expect(putWl.status).toBe(200);
    expect(putWl.headers.get("cache-control")).toContain("no-store");

    // Copiar a Análisis escribe en clave canónica (scope="vehicle", vehicleId=vehicle.id)
    const copyRes = await app.request(
      `/api/watchlist/${wl.id}/copy-to-analysis`,
      {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
          targetVehicleId: vehicle.id,
          conflictPolicy: "overwrite_conflicts",
          linkVehicle: true,
        }),
      },
    );
    expect(copyRes.status).toBe(200);
    const vehSnap =
      await container.repositories.instrumentXraySnapshots.findByVehicleId(
        LOCAL_USER_ID,
        vehicle.id,
      );
    expect(vehSnap?.scope).toBe("vehicle");
    expect(vehSnap?.topHoldings[0]?.symbol).toBe("ASML");

    // Si el vehículo recibe edición manual más reciente, re-copiar NO la sobrescribe
    clock.setIso("2026-12-31T10:00:00.000Z");
    await app.request(`/api/vehicles/${vehicle.id}/xray`, {
      method: "PUT",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        topHoldings: [{ symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 800 }],
      }),
    });
    await app.request(`/api/watchlist/${wl.id}/copy-to-analysis`, {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        targetVehicleId: vehicle.id,
        conflictPolicy: "skip_conflicts",
        linkVehicle: true,
      }),
    });
    const afterRecopy =
      await container.repositories.instrumentXraySnapshots.findByVehicleId(
        LOCAL_USER_ID,
        vehicle.id,
      );
    expect(afterRecopy?.topHoldings[0]?.symbol).toBe("NVDA");

    // OWASP: 401 sin cookie, 403 sin X-Cierre-Client o con Origin ajeno, 400 ticker SSRF / duplicados, 404 UUID ajeno
    expect(
      (await app.request(`/api/vehicles/${vehicle.id}/xray`)).status,
    ).toBe(401);
    expect(
      (await app.request("/api/instruments/xray-known-holdings")).status,
    ).toBe(401);
    expect(
      (
        await app.request(`/api/vehicles/${vehicle.id}/xray`, {
          method: "PUT",
          headers: {
            Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
            Origin: "http://127.0.0.1:3456",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ topHoldings: [] }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request("/api/market-data/yahoo/xray/preview", {
          method: "POST",
          headers: {
            ...jsonAuthHeaders(),
            Origin: "https://evil.example",
          },
          body: JSON.stringify({ yahooTicker: "VWCE.DE" }),
        })
      ).status,
    ).toBe(403);

    const ssrfRes = await app.request("/api/market-data/yahoo/xray/preview", {
      method: "POST",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({ yahooTicker: "https://169.254.169.254/latest" }),
    });
    expect(ssrfRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await ssrfRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const dupRes = await app.request(`/api/vehicles/${vehicle.id}/xray`, {
      method: "PUT",
      headers: jsonAuthHeaders(),
      body: JSON.stringify({
        topHoldings: [
          { symbol: "AAPL", name: "Apple Inc.", weightBps: 500 },
          { symbol: null, name: "Apple", weightBps: 300 },
        ],
      }),
    });
    expect(dupRes.status).toBe(400);

    expect(
      (
        await app.request(`/api/vehicles/${MISSING_UUID}/xray`, {
          headers: authHeaders(),
        })
      ).status,
    ).toBe(404);
  });
});
