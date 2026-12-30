import { describe, expect, it } from "vitest";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import {
  XRayOverlapCalculator,
  type XRayOverlapCandidateInstrument,
} from "@/domain/services/enrichment/XRayOverlapCalculator";
import { normalizeHoldingCanonicalKey } from "@/domain/services/enrichment/xray-overlap-helpers";

const NOW = "2026-12-26T10:00:00.000Z";
const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";
const ID_D = "44444444-4444-4444-8444-444444444444";
const ID_E = "55555555-5555-4555-8555-555555555555";
const ID_BENCH = "66666666-6666-4666-8666-666666666666";
const VEH_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VEH_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VEH_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const VEH_D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function makeSnapshot(params: {
  id: string;
  scope: "vehicle" | "analysis" | "watchlist";
  instrumentId: string;
  yahooTicker: string | null;
  coverageStatus: "full" | "partial" | "unavailable";
  topHoldings: {
    symbol: string | null;
    name: string;
    weightBps: number;
    source?: "yahoo" | "manual" | "manual_override";
    yahooWeightBps?: number | null;
  }[];
  sectorWeights: {
    sector:
      | "technology"
      | "financial_services"
      | "healthcare"
      | "industrials"
      | "consumer_cyclical";
    weightBps: number;
  }[];
  assetAllocationSource?: "yahoo" | "manual";
  sectorWeightsSource?: "yahoo" | "manual";
  fetchedAt?: string | null;
}) {
  return createInstrumentXRaySnapshot({
    id: params.id,
    userId: "local-user",
    scope: params.scope,
    vehicleId: params.scope === "vehicle" ? params.instrumentId : null,
    analysisInstrumentId:
      params.scope === "analysis" ? params.instrumentId : null,
    watchlistInstrumentId:
      params.scope === "watchlist" ? params.instrumentId : null,
    yahooTicker: params.yahooTicker,
    coverageStatus: params.coverageStatus,
    stockBps: params.coverageStatus === "unavailable" ? null : 9900,
    assetAllocationSource: params.assetAllocationSource,
    topHoldings: params.topHoldings,
    sectorWeights: params.sectorWeights,
    sectorWeightsSource: params.sectorWeightsSource,
    fetchedAt: params.fetchedAt !== undefined ? params.fetchedAt : NOW,
    updatedAt: NOW,
  });
}

describe("XRayOverlapCalculator", () => {
  it("normaliza claves canónicas priorizando symbol en mayúsculas y depurando nombres sin ticker", () => {
    expect(
      normalizeHoldingCanonicalKey({
        symbol: " aapl ",
        name: "Apple Inc.",
        weightBps: 400,
      }),
    ).toBe("AAPL");

    expect(
      normalizeHoldingCanonicalKey({
        symbol: null,
        name: "Alphabet Inc. Class A",
        weightBps: 200,
      }),
    ).toBe("alphabet");

    expect(
      normalizeHoldingCanonicalKey({
        symbol: null,
        name: "Telefónica, S.A.",
        weightBps: 150,
      }),
    ).toBe("telefonica");
  });

  it("calcula modo portfolio_weighted con cobertura real, exclusiones tipadas, pesos normalizados a 10000 bps y solapamiento por pares", () => {
    const instruments: XRayOverlapCandidateInstrument[] = [
      {
        id: ID_BENCH,
        name: "MSCI World",
        yahooTicker: null,
        isBenchmark: true,
        linkedVehicleId: null,
      },
      {
        id: ID_A,
        name: "ETF Global A",
        yahooTicker: "IWDA.AS",
        isBenchmark: false,
        linkedVehicleId: VEH_A,
      },
      {
        id: ID_B,
        name: "ETF Global B",
        yahooTicker: "VWCE.DE",
        isBenchmark: false,
        linkedVehicleId: VEH_B,
      },
      {
        id: ID_C,
        name: "Fondo UCITS Sin X-Ray",
        yahooTicker: "0P00000RQC.F",
        isBenchmark: false,
        linkedVehicleId: VEH_C,
      },
      {
        id: ID_D,
        name: "Plan Pensiones Sin Snapshot",
        yahooTicker: null,
        isBenchmark: false,
        linkedVehicleId: VEH_D,
      },
      {
        id: ID_E,
        name: "Candidato No Vinculado",
        yahooTicker: "EUNL.DE",
        isBenchmark: false,
        linkedVehicleId: null,
      },
    ];

    const snapA = makeSnapshot({
      id: "10000000-0000-4000-8000-000000000001",
      scope: "analysis",
      instrumentId: ID_A,
      yahooTicker: "IWDA.AS",
      coverageStatus: "full",
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 1200 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 800 },
        { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 500 },
      ],
      sectorWeights: [
        { sector: "technology", weightBps: 3000 },
        { sector: "financial_services", weightBps: 1500 },
      ],
    });

    const snapB = makeSnapshot({
      id: "10000000-0000-4000-8000-000000000002",
      scope: "analysis",
      instrumentId: ID_B,
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 1000 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 600 },
        { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 400 },
      ],
      sectorWeights: [
        { sector: "technology", weightBps: 2000 },
        { sector: "healthcare", weightBps: 1200 },
      ],
    });

    const snapC = makeSnapshot({
      id: "10000000-0000-4000-8000-000000000003",
      scope: "analysis",
      instrumentId: ID_C,
      yahooTicker: "0P00000RQC.F",
      coverageStatus: "unavailable",
      topHoldings: [],
      sectorWeights: [],
    });

    // Valores cartera: A=600_000 (60% de cubiertos), B=400_000 (40% de cubiertos), C=250_000 (unavailable), D=0 (zero_portfolio_value)
    // Total portfolio vinculados >0: 600_000 + 400_000 + 250_000 = 1_250_000; Cubiertos = 1_000_000 => 8000 bps (80,00%)
    const result = XRayOverlapCalculator.calculate({
      scope: "analysis",
      mode: "portfolio_weighted",
      instruments,
      snapshotsByInstrumentId: new Map([
        [ID_A, snapA],
        [ID_B, snapB],
        [ID_C, snapC],
      ]),
      portfolioValuesByVehicleId: new Map([
        [VEH_A, 600_000],
        [VEH_B, 400_000],
        [VEH_C, 250_000],
        [VEH_D, 0],
      ]),
    });

    expect(result.scope).toBe("analysis");
    expect(result.mode).toBe("portfolio_weighted");
    expect(result.totalPortfolioValueCents).toBe(1_250_000);
    expect(result.coveredPortfolioValueCents).toBe(1_000_000);
    expect(result.coverageBps).toBe(8000);

    // Pesos cubiertos exactos: 6000 + 4000 = 10000
    expect(result.coveredInstruments).toHaveLength(2);
    expect(
      result.coveredInstruments.reduce((acc, item) => acc + item.weightBps, 0),
    ).toBe(10000);
    expect(
      result.coveredInstruments.find((item) => item.instrumentId === ID_A)
        ?.weightBps,
    ).toBe(6000);
    expect(
      result.coveredInstruments.find((item) => item.instrumentId === ID_B)
        ?.weightBps,
    ).toBe(4000);

    // Exclusiones explícitas (benchmark omitido por defecto)
    expect(
      result.excludedInstruments.find((item) => item.instrumentId === ID_C),
    ).toMatchObject({
      reason: "no_xray_data",
      portfolioValueCents: 250_000,
    });
    expect(
      result.excludedInstruments.find((item) => item.instrumentId === ID_D),
    ).toMatchObject({
      reason: "zero_portfolio_value",
      portfolioValueCents: 0,
    });
    expect(
      result.excludedInstruments.find((item) => item.instrumentId === ID_E),
    ).toMatchObject({
      reason: "not_linked_vehicle",
      portfolioValueCents: null,
    });
    expect(
      result.excludedInstruments.some((item) => item.instrumentId === ID_BENCH),
    ).toBe(false);

    // Empresas solapadas: AAPL (0.6*1200 + 0.4*1000 = 1120) y MSFT (0.6*800 + 0.4*600 = 720)
    expect(result.overlappingCompaniesCount).toBe(2);
    expect(result.holdings[0]).toMatchObject({
      canonicalKey: "AAPL",
      instrumentsCount: 2,
      combinedWeightBps: 1120,
    });
    expect(result.holdings[1]).toMatchObject({
      canonicalKey: "MSFT",
      instrumentsCount: 2,
      combinedWeightBps: 720,
    });
    // Top 5 combinada: 1120 + 720 + 300 (NVDA) + 160 (AMZN) = 2300
    expect(result.top5CombinedWeightBps).toBe(2300);

    // Exposición sectorial: technology = 0.6*3000 + 0.4*2000 = 2600; financial = 900; healthcare = 480
    expect(result.aggregatedSectors).toEqual([
      { sector: "technology", weightBps: 2600 },
      { sector: "financial_services", weightBps: 900 },
      { sector: "healthcare", weightBps: 480 },
    ]);

    // Solapamiento por pares (A, B): min(1200,1000) + min(800,600) = 1600 bps => "high"
    expect(result.pairOverlaps).toEqual([
      {
        instrumentAId: ID_A,
        instrumentAName: "ETF Global A",
        instrumentBId: ID_B,
        instrumentBName: "ETF Global B",
        commonHoldingsCount: 2,
        minOverlapBps: 1600,
        level: "high",
      },
    ]);
  });

  it("calcula modo equal en watchlist repartiendo 10000 bps exactos (3 instrumentos = 3334+3333+3333) y niveles medium/low", () => {
    const instruments: XRayOverlapCandidateInstrument[] = [
      {
        id: ID_A,
        name: "Fondo 1",
        yahooTicker: "A.DE",
        isBenchmark: false,
        linkedVehicleId: null,
      },
      {
        id: ID_B,
        name: "Fondo 2",
        yahooTicker: "B.DE",
        isBenchmark: false,
        linkedVehicleId: null,
      },
      {
        id: ID_C,
        name: "Fondo 3",
        yahooTicker: "C.DE",
        isBenchmark: false,
        linkedVehicleId: null,
      },
      {
        id: ID_D,
        name: "Fondo 4 Sin Snapshot",
        yahooTicker: "D.DE",
        isBenchmark: false,
        linkedVehicleId: null,
      },
    ];

    const snapA = makeSnapshot({
      id: "20000000-0000-4000-8000-000000000001",
      scope: "watchlist",
      instrumentId: ID_A,
      yahooTicker: "A.DE",
      coverageStatus: "full",
      topHoldings: [
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 600 },
        { symbol: null, name: "Alphabet Inc. Class A", weightBps: 300 },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 3000 }],
    });
    const snapB = makeSnapshot({
      id: "20000000-0000-4000-8000-000000000002",
      scope: "watchlist",
      instrumentId: ID_B,
      yahooTicker: "B.DE",
      coverageStatus: "full",
      topHoldings: [
        { symbol: "MSFT", name: "Microsoft", weightBps: 550 },
        { symbol: null, name: "Alphabet Inc.", weightBps: 250 },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 2400 }],
    });
    const snapC = makeSnapshot({
      id: "20000000-0000-4000-8000-000000000003",
      scope: "watchlist",
      instrumentId: ID_C,
      yahooTicker: "C.DE",
      coverageStatus: "full",
      topHoldings: [{ symbol: "MSFT", name: "Microsoft", weightBps: 200 }],
      sectorWeights: [{ sector: "industrials", weightBps: 1800 }],
    });

    const result = XRayOverlapCalculator.calculate({
      scope: "watchlist",
      mode: "equal",
      instruments,
      snapshotsByInstrumentId: new Map([
        [ID_A, snapA],
        [ID_B, snapB],
        [ID_C, snapC],
      ]),
    });

    expect(result.totalPortfolioValueCents).toBeNull();
    expect(result.coveredPortfolioValueCents).toBeNull();
    expect(result.coverageBps).toBe(7500); // 3 de 4
    expect(
      result.coveredInstruments.reduce((acc, item) => acc + item.weightBps, 0),
    ).toBe(10000);
    expect(result.excludedInstruments).toEqual([
      {
        instrumentId: ID_D,
        vehicleId: null,
        instrumentName: "Fondo 4 Sin Snapshot",
        yahooTicker: "D.DE",
        reason: "no_snapshot",
        portfolioValueCents: null,
      },
    ]);

    // Par (A, B): MSFT min(600,550)=550 + alphabet min(300,250)=250 => 800 bps ("medium")
    const pairAB = result.pairOverlaps.find(
      (p) => p.instrumentAId === ID_A && p.instrumentBId === ID_B,
    );
    expect(pairAB).toMatchObject({
      commonHoldingsCount: 2,
      minOverlapBps: 800,
      level: "medium",
    });

    // Par (A, C): MSFT min(600,200)=200 bps => "low"
    const pairAC = result.pairOverlaps.find(
      (p) => p.instrumentAId === ID_A && p.instrumentBId === ID_C,
    );
    expect(pairAC).toMatchObject({
      commonHoldingsCount: 1,
      minOverlapBps: 200,
      level: "low",
    });
  });

  it("Escenario 8: cruza posición manual sin ticker por nombre unívoco, evita falsos positivos y propaga source en breakdown", () => {
    const instruments: XRayOverlapCandidateInstrument[] = [
      { id: ID_B, name: "Fondo Manual UCITS", yahooTicker: null, isBenchmark: false, linkedVehicleId: VEH_B },
      { id: ID_A, name: "ETF Híbrido", yahooTicker: "VWCE.DE", isBenchmark: false, linkedVehicleId: VEH_A },
      { id: ID_C, name: "Fondo Sin Cobertura", yahooTicker: null, isBenchmark: false, linkedVehicleId: VEH_C },
    ];

    const snapManual = makeSnapshot({
      id: "30000000-0000-4000-8000-000000000001",
      scope: "vehicle",
      instrumentId: VEH_B,
      yahooTicker: null,
      coverageStatus: "partial",
      assetAllocationSource: "manual",
      sectorWeightsSource: "manual",
      fetchedAt: null,
      topHoldings: [
        { symbol: null, name: "Apple", weightBps: 6000, source: "manual" },
        { symbol: null, name: "Alphabet Inc.", weightBps: 4700, source: "manual" },
      ],
      sectorWeights: [],
    });

    const snapHybrid = makeSnapshot({
      id: "30000000-0000-4000-8000-000000000002",
      scope: "vehicle",
      instrumentId: VEH_A,
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 412, source: "yahoo" },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 390, source: "manual_override", yahooWeightBps: 378 },
        { symbol: "GOOG", name: "Alphabet Inc. Class C", weightBps: 200, source: "yahoo" },
        { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 210, source: "yahoo" },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 2500 }],
    });

    const result = XRayOverlapCalculator.calculate({
      scope: "analysis",
      mode: "equal",
      instruments,
      snapshotsByInstrumentId: new Map([
        [ID_B, snapManual],
        [ID_A, snapHybrid],
      ]),
    });

    // Apple sin ticker se cruza con AAPL mostrando "Apple Inc. (AAPL)" y source por instrumento
    const apple = result.holdings.find((h) => h.canonicalKey === "AAPL");
    expect(apple).toMatchObject({
      canonicalKey: "AAPL",
      symbol: "AAPL",
      name: "Apple Inc.",
      instrumentsCount: 2,
    });
    expect(apple?.breakdown).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ instrumentId: ID_A, source: "yahoo" }),
        expect.objectContaining({ instrumentId: ID_B, source: "manual" }),
      ]),
    );

    const msft = result.holdings.find((h) => h.canonicalKey === "MSFT");
    expect(msft?.breakdown[0]?.source).toBe("manual_override");

    // Alphabet ambiguo (GOOG + GOOGL) NO colisiona con "Alphabet Inc." sin ticker
    expect(result.holdings.find((h) => h.canonicalKey === "alphabet")?.instrumentsCount).toBe(1);

    // Metadatos híbridos y vehicleId en covered y excluded
    const manualMeta = result.coveredInstruments.find((c) => c.instrumentId === ID_B);
    expect(manualMeta).toMatchObject({
      vehicleId: VEH_B,
      compositionOrigin: "manual",
      holdingsCount: 2,
      hasWeightOverflow: true,
      fetchedAt: null,
      updatedAt: NOW,
    });
    const hybridMeta = result.coveredInstruments.find((c) => c.instrumentId === ID_A);
    expect(hybridMeta).toMatchObject({
      vehicleId: VEH_A,
      compositionOrigin: "hybrid",
      holdingsCount: 4,
      hasWeightOverflow: false,
      fetchedAt: NOW,
      updatedAt: NOW,
    });
    expect(result.excludedInstruments[0]).toMatchObject({
      instrumentId: ID_C,
      vehicleId: VEH_C,
    });
  });

  it("eleva el límite de filas combinadas a 50 y expone totalHoldingsCount cuando hay más de 50 compañías", () => {
    const instruments: XRayOverlapCandidateInstrument[] = [
      { id: ID_A, name: "Fondo Amplio A", yahooTicker: "A.DE", isBenchmark: false, linkedVehicleId: VEH_A },
      { id: ID_B, name: "Fondo Amplio B", yahooTicker: "B.DE", isBenchmark: false, linkedVehicleId: VEH_B },
    ];

    const holdingsA = Array.from({ length: 35 }, (_, idx) => ({
      symbol: `HA${idx + 1}`,
      name: `Holding A ${idx + 1}`,
      weightBps: 200 - idx,
    }));
    const holdingsB = Array.from({ length: 25 }, (_, idx) => ({
      symbol: `HB${idx + 1}`,
      name: `Holding B ${idx + 1}`,
      weightBps: 180 - idx,
    }));

    const result = XRayOverlapCalculator.calculate({
      scope: "analysis",
      mode: "equal",
      instruments,
      snapshotsByInstrumentId: new Map([
        [ID_A, makeSnapshot({ id: "40000000-0000-4000-8000-000000000001", scope: "vehicle", instrumentId: VEH_A, yahooTicker: "A.DE", coverageStatus: "partial", topHoldings: holdingsA, sectorWeights: [] })],
        [ID_B, makeSnapshot({ id: "40000000-0000-4000-8000-000000000002", scope: "vehicle", instrumentId: VEH_B, yahooTicker: "B.DE", coverageStatus: "partial", topHoldings: holdingsB, sectorWeights: [] })],
      ]),
    });

    expect(result.totalHoldingsCount).toBe(60);
    expect(result.holdings).toHaveLength(50);
  });
});
