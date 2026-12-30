import { describe, expect, it } from "vitest";
import {
  computeXRayCompositionOrigin,
  computeXRayHoldingsTotalWeightBps,
  createInstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import { ValidationError } from "@/domain/errors/DomainError";

const USER_ID = "local-user";
const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const ANALYSIS_ID = "22222222-2222-4222-8222-222222222222";
const WATCHLIST_ID = "33333333-3333-4333-8333-333333333333";
const SNAP_ID = "44444444-4444-4444-8444-444444444444";
const NOW_ISO = "2026-12-30T10:00:00.000Z";

describe("InstrumentXRaySnapshot (Spec 24 — S76)", () => {
  it("soporta scope='vehicle' 100% manual con yahooTicker y fetchedAt nulos y fuentes manuales", () => {
    const snapshot = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "vehicle",
      vehicleId: VEHICLE_ID,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: null,
      coverageStatus: "full",
      stockBps: 9850,
      bondBps: 0,
      cashBps: 150,
      otherBps: 0,
      assetAllocationSource: "manual",
      topHoldings: [
        {
          symbol: "asml",
          name: "ASML Holding N.V.",
          weightBps: 450,
          source: "manual",
          yahooWeightBps: null,
        },
        {
          symbol: null,
          name: "LVMH Moet Hennessy",
          weightBps: 620,
          source: "manual",
          yahooWeightBps: null,
        },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 2500 }],
      sectorWeightsSource: "manual",
      fetchedAt: null,
      updatedAt: NOW_ISO,
    });

    expect(snapshot.scope).toBe("vehicle");
    expect(snapshot.vehicleId).toBe(VEHICLE_ID);
    expect(snapshot.analysisInstrumentId).toBeNull();
    expect(snapshot.watchlistInstrumentId).toBeNull();
    expect(snapshot.yahooTicker).toBeNull();
    expect(snapshot.fetchedAt).toBeNull();
    expect(snapshot.assetAllocationSource).toBe("manual");
    expect(snapshot.sectorWeightsSource).toBe("manual");
    expect(snapshot.topHoldings).toEqual([
      {
        symbol: null,
        name: "LVMH Moet Hennessy",
        weightBps: 620,
        source: "manual",
        yahooWeightBps: null,
      },
      {
        symbol: "ASML",
        name: "ASML Holding N.V.",
        weightBps: 450,
        source: "manual",
        yahooWeightBps: null,
      },
    ]);
    expect(computeXRayCompositionOrigin(snapshot)).toBe("manual");
    expect(computeXRayHoldingsTotalWeightBps(snapshot.topHoldings)).toBe(1070);
  });

  it("exige XOR estricto de claves foráneas entre vehicle, analysis y watchlist", () => {
    const base = {
      id: SNAP_ID,
      userId: USER_ID,
      yahooTicker: null,
      coverageStatus: "unavailable" as const,
      topHoldings: [],
      sectorWeights: [],
      fetchedAt: null,
      updatedAt: NOW_ISO,
    };

    // scope=vehicle sin vehicleId
    expect(() =>
      createInstrumentXRaySnapshot({
        ...base,
        scope: "vehicle",
        vehicleId: null,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
      }),
    ).toThrow(ValidationError);

    // scope=vehicle con analysisInstrumentId informado
    expect(() =>
      createInstrumentXRaySnapshot({
        ...base,
        scope: "vehicle",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: ANALYSIS_ID,
        watchlistInstrumentId: null,
      }),
    ).toThrow(ValidationError);

    // scope=analysis con vehicleId informado
    expect(() =>
      createInstrumentXRaySnapshot({
        ...base,
        scope: "analysis",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: ANALYSIS_ID,
        watchlistInstrumentId: null,
      }),
    ).toThrow(ValidationError);

    // scope=watchlist con vehicleId informado
    expect(() =>
      createInstrumentXRaySnapshot({
        ...base,
        scope: "watchlist",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: null,
        watchlistInstrumentId: WATCHLIST_ID,
      }),
    ).toThrow(ValidationError);
  });

  it("acepta hasta 50 posiciones, rechaza 51 y valida source/yahooWeightBps y yahooTicker anti-SSRF", () => {
    const fiftyHoldings = Array.from({ length: 50 }, (_, index) => ({
      symbol: `SYM${index + 1}`,
      name: `Holding ${index + 1}`,
      weightBps: 100,
      source: index < 10 ? ("yahoo" as const) : ("manual" as const),
      yahooWeightBps: null,
    }));

    const valid50 = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "vehicle",
      vehicleId: VEHICLE_ID,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: " vwce.de ",
      coverageStatus: "full",
      topHoldings: fiftyHoldings,
      sectorWeights: [],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(valid50.yahooTicker).toBe("VWCE.DE");
    expect(valid50.topHoldings).toHaveLength(50);
    expect(computeXRayCompositionOrigin(valid50)).toBe("hybrid");

    // 51 holdings -> ValidationError
    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "vehicle",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        yahooTicker: "VWCE.DE",
        coverageStatus: "full",
        topHoldings: [
          ...fiftyHoldings,
          { symbol: "EXTRA", name: "Extra 51", weightBps: 50, source: "manual" },
        ],
        sectorWeights: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // manual_override conserva yahooWeightBps; yahoo/manual lo normalizan a null
    const overrideSnap = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "vehicle",
      vehicleId: VEHICLE_ID,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "partial",
      topHoldings: [
        {
          symbol: "MSFT",
          name: "Microsoft Corp.",
          weightBps: 390,
          source: "manual_override",
          yahooWeightBps: 378,
        },
        {
          symbol: "AAPL",
          name: "Apple Inc.",
          weightBps: 420,
        },
      ],
      sectorWeights: [],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(overrideSnap.topHoldings[0]).toEqual({
      symbol: "AAPL",
      name: "Apple Inc.",
      weightBps: 420,
      source: "yahoo",
      yahooWeightBps: null,
    });
    expect(overrideSnap.topHoldings[1]).toEqual({
      symbol: "MSFT",
      name: "Microsoft Corp.",
      weightBps: 390,
      source: "manual_override",
      yahooWeightBps: 378,
    });
    expect(computeXRayCompositionOrigin(overrideSnap)).toBe("hybrid");

    // yahooWeightBps fuera de rango -> ValidationError
    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "vehicle",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        yahooTicker: "VWCE.DE",
        coverageStatus: "partial",
        topHoldings: [
          {
            symbol: "MSFT",
            name: "Microsoft Corp.",
            weightBps: 390,
            source: "manual_override",
            yahooWeightBps: 10001,
          },
        ],
        sectorWeights: [],
        fetchedAt: NOW_ISO,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // yahooTicker malicioso (anti-SSRF) -> ValidationError
    expect(() =>
      createInstrumentXRaySnapshot({
        id: SNAP_ID,
        userId: USER_ID,
        scope: "vehicle",
        vehicleId: VEHICLE_ID,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        yahooTicker: "https://evil.test/x",
        coverageStatus: "unavailable",
        topHoldings: [],
        sectorWeights: [],
        fetchedAt: null,
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("calcula correctamente compositionOrigin para empty, yahoo, manual y hybrid", () => {
    const emptySnap = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "analysis",
      vehicleId: null,
      analysisInstrumentId: ANALYSIS_ID,
      watchlistInstrumentId: null,
      yahooTicker: null,
      coverageStatus: "unavailable",
      topHoldings: [],
      sectorWeights: [],
      fetchedAt: null,
      updatedAt: NOW_ISO,
    });
    expect(computeXRayCompositionOrigin(emptySnap)).toBe("empty");

    const yahooSnap = createInstrumentXRaySnapshot({
      id: SNAP_ID,
      userId: USER_ID,
      scope: "analysis",
      vehicleId: null,
      analysisInstrumentId: ANALYSIS_ID,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      stockBps: 9900,
      assetAllocationSource: "yahoo",
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 420 }],
      sectorWeights: [{ sector: "technology", weightBps: 2500 }],
      sectorWeightsSource: "yahoo",
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(computeXRayCompositionOrigin(yahooSnap)).toBe("yahoo");

    const hybridByManualSectors = createInstrumentXRaySnapshot({
      ...yahooSnap,
      sectorWeightsSource: "manual",
    });
    expect(computeXRayCompositionOrigin(hybridByManualSectors)).toBe("hybrid");
  });
});
