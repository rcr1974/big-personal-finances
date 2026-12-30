import { describe, expect, it } from "vitest";
import {
  createInstrumentXRaySnapshot,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import {
  XRayCompositionMerger,
  type YahooXRayIncomingPayload,
} from "@/domain/services/enrichment/XRayCompositionMerger";
import { MAX_XRAY_HOLDINGS } from "@/shared/contracts/xray.contract";

const NOW = "2026-12-30T10:00:00.000Z";
const SNAP_ID = "10000000-0000-4000-8000-000000000001";
const VEH_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function makeExistingSnapshot(
  overrides: Partial<Parameters<typeof createInstrumentXRaySnapshot>[0]> = {},
): InstrumentXRaySnapshot {
  return createInstrumentXRaySnapshot({
    id: SNAP_ID,
    userId: "local-user",
    scope: "vehicle",
    vehicleId: VEH_ID,
    analysisInstrumentId: null,
    watchlistInstrumentId: null,
    yahooTicker: "VWCE.DE",
    coverageStatus: "full",
    stockBps: 9800,
    bondBps: 0,
    cashBps: 200,
    otherBps: 0,
    assetAllocationSource: "yahoo",
    peHundredths: 2000,
    pbHundredths: 300,
    peCategoryHundredths: 1900,
    pbCategoryHundredths: 280,
    topHoldings: [],
    sectorWeights: [{ sector: "technology", weightBps: 2500 }],
    sectorWeightsSource: "yahoo",
    fetchedAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

function makeYahooPayload(
  overrides: Partial<YahooXRayIncomingPayload> = {},
): YahooXRayIncomingPayload {
  return {
    yahooTicker: "VWCE.DE",
    stockBps: 9850,
    bondBps: 50,
    cashBps: 100,
    otherBps: 0,
    peHundredths: 2150,
    pbHundredths: 325,
    peCategoryHundredths: 2010,
    pbCategoryHundredths: 295,
    topHoldings: [
      { symbol: "AAPL", name: "Apple Inc.", weightBps: 425 },
      { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 382 },
      { symbol: "LLY", name: "Eli Lilly and Co.", weightBps: 120 },
    ],
    sectorWeights: [
      { sector: "technology", weightBps: 2650 },
      { sector: "financial_services", weightBps: 1550 },
    ],
    ...overrides,
  };
}

describe("XRayCompositionMerger", () => {
  it("crea composición pura de Yahoo cuando no existe snapshot previo", () => {
    const merged = XRayCompositionMerger.merge({
      existing: null,
      incomingYahoo: makeYahooPayload(),
    });

    expect(merged.compositionOrigin).toBe("yahoo");
    expect(merged.coverageStatus).toBe("full");
    expect(merged.assetAllocationSource).toBe("yahoo");
    expect(merged.sectorWeightsSource).toBe("yahoo");
    expect(merged.totalHoldingsWeightBps).toBe(927);
    expect(merged.hasWeightOverflow).toBe(false);
    expect(merged.topHoldings).toEqual([
      {
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 425,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: "MSFT",
        name: "Microsoft Corp.",
        weightBps: 382,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: "LLY",
        name: "Eli Lilly and Co.",
        weightBps: 120,
        source: "yahoo",
        yahooWeightBps: null,
      },
    ]);
  });

  it("Escenario 4: fusiona Yahoo sin destruir manuales ni overrides, actualiza yahooWeightBps y respeta bloques manuales", () => {
    const existing = makeExistingSnapshot({
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 412, source: "yahoo" },
        {
          symbol: "OLD",
          name: "Antigua Yahoo Inc.",
          weightBps: 250,
          source: "yahoo",
        },
        {
          symbol: "MSFT",
          name: "Microsoft Corp.",
          weightBps: 390,
          source: "manual_override",
          yahooWeightBps: 378,
        },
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
        {
          symbol: "SAP",
          name: "SAP SE",
          weightBps: 95,
          source: "manual",
        },
        {
          symbol: "MC.PA",
          name: "LVMH",
          weightBps: 85,
          source: "manual",
        },
      ],
      sectorWeights: [{ sector: "healthcare", weightBps: 1800 }],
      sectorWeightsSource: "manual",
      assetAllocationSource: "yahoo",
    });

    const snapshotBefore = structuredClone(existing);
    const merged = XRayCompositionMerger.merge({
      existing,
      incomingYahoo: makeYahooPayload(),
    });

    // Inmutabilidad del snapshot de entrada
    expect(existing).toEqual(snapshotBefore);

    // Yahoo actualizadas + nueva LLY, OLD sustituida, MSFT mantiene 390 y actualiza yahooWeightBps a 382, 4 manuales intactas
    expect(merged.topHoldings.find((h) => h.symbol === "AAPL")).toEqual({
      symbol: "AAPL",
      name: "Apple Inc.",
      weightBps: 425,
      source: "yahoo",
      yahooWeightBps: null,
    });
    expect(merged.topHoldings.find((h) => h.symbol === "LLY")).toEqual({
      symbol: "LLY",
      name: "Eli Lilly and Co.",
      weightBps: 120,
      source: "yahoo",
      yahooWeightBps: null,
    });
    expect(merged.topHoldings.find((h) => h.symbol === "OLD")).toBeUndefined();
    expect(merged.topHoldings.find((h) => h.symbol === "MSFT")).toEqual({
      symbol: "MSFT",
      name: "Microsoft Corp.",
      weightBps: 390,
      source: "manual_override",
      yahooWeightBps: 382,
    });
    expect(
      merged.topHoldings.filter((h) => h.source === "manual").map((h) => h.symbol),
    ).toEqual(["ASML", "NOVO-B.CO", "SAP", "MC.PA"]);

    // Sectores manuales preservados; reparto de activos (yahoo) y valoración refrescados
    expect(merged.sectorWeightsSource).toBe("manual");
    expect(merged.sectorWeights).toEqual([
      { sector: "healthcare", weightBps: 1800 },
    ]);
    expect(merged.assetAllocationSource).toBe("yahoo");
    expect(merged.stockBps).toBe(9850);
    expect(merged.peHundredths).toBe(2150);
    expect(merged.compositionOrigin).toBe("hybrid");
    expect(merged.coverageStatus).toBe("full");
  });

  it("cruza posición manual sin ticker por nombre normalizado y degrada manual_override ausente en Yahoo a manual", () => {
    const existing = makeExistingSnapshot({
      topHoldings: [
        { symbol: null, name: "Apple", weightBps: 500, source: "manual" },
        {
          symbol: "DROP",
          name: "Ex Yahoo Corp.",
          weightBps: 210,
          source: "manual_override",
          yahooWeightBps: 195,
        },
      ],
      assetAllocationSource: "manual",
      stockBps: 9000,
      bondBps: 1000,
      cashBps: null,
      otherBps: null,
      sectorWeights: [],
      sectorWeightsSource: "manual",
    });

    const merged = XRayCompositionMerger.merge({
      existing,
      incomingYahoo: makeYahooPayload({
        topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 425 }],
      }),
    });

    // "Apple" (sin ticker) coincide con "AAPL" de Yahoo => pasa a manual_override sin duplicar AAPL
    expect(merged.topHoldings).toEqual([
      {
        symbol: null,
        name: "Apple",
        weightBps: 500,
        source: "manual_override",
        yahooWeightBps: 425,
      },
      {
        symbol: "DROP",
        name: "Ex Yahoo Corp.",
        weightBps: 210,
        source: "manual",
        yahooWeightBps: null,
      },
    ]);

    // Reparto manual no vacío preservado; sectores manuales vacíos adoptan Yahoo
    expect(merged.assetAllocationSource).toBe("manual");
    expect(merged.stockBps).toBe(9000);
    expect(merged.bondBps).toBe(1000);
    expect(merged.sectorWeightsSource).toBe("yahoo");
    expect(merged.sectorWeights).toHaveLength(2);
  });

  it("Escenario 5: restaura una posición individual y soporta resetManual=true descartando todo lo manual", () => {
    const restored = XRayCompositionMerger.restoreHoldingToYahoo({
      symbol: "MSFT",
      name: "Microsoft Corp.",
      weightBps: 390,
      source: "manual_override",
      yahooWeightBps: 382,
    });
    expect(restored).toEqual({
      symbol: "MSFT",
      name: "Microsoft Corp.",
      weightBps: 382,
      source: "yahoo",
      yahooWeightBps: null,
    });

    const untouchedManual = XRayCompositionMerger.restoreHoldingToYahoo({
      symbol: "ASML",
      name: "ASML",
      weightBps: 115,
      source: "manual",
      yahooWeightBps: null,
    });
    expect(untouchedManual.source).toBe("manual");

    const existing = makeExistingSnapshot({
      topHoldings: [
        {
          symbol: "MSFT",
          name: "Microsoft Corp.",
          weightBps: 390,
          source: "manual_override",
          yahooWeightBps: 378,
        },
        { symbol: "ASML", name: "ASML", weightBps: 115, source: "manual" },
      ],
      assetAllocationSource: "manual",
      stockBps: 8000,
      sectorWeightsSource: "manual",
      sectorWeights: [{ sector: "healthcare", weightBps: 1800 }],
    });

    const reset = XRayCompositionMerger.merge({
      existing,
      incomingYahoo: makeYahooPayload(),
      resetManual: true,
    });

    expect(reset.compositionOrigin).toBe("yahoo");
    expect(reset.assetAllocationSource).toBe("yahoo");
    expect(reset.stockBps).toBe(9850);
    expect(reset.sectorWeightsSource).toBe("yahoo");
    expect(reset.topHoldings.every((h) => h.source === "yahoo")).toBe(true);
    expect(reset.topHoldings.find((h) => h.symbol === "ASML")).toBeUndefined();
    expect(reset.topHoldings.find((h) => h.symbol === "MSFT")?.weightBps).toBe(
      382,
    );
  });

  it("Escenario 6: permite overflow > 100,00% sin borrar datos marcando hasWeightOverflow=true", () => {
    const existing = makeExistingSnapshot({
      topHoldings: [
        { symbol: "MAN1", name: "Manual 1", weightBps: 4000, source: "manual" },
        { symbol: "MAN2", name: "Manual 2", weightBps: 3500, source: "manual" },
      ],
    });

    const yahooHoldings = Array.from({ length: 10 }, (_, idx) => ({
      symbol: `Y${idx + 1}`,
      name: `Yahoo ${idx + 1}`,
      weightBps: 320,
    }));

    const merged = XRayCompositionMerger.merge({
      existing,
      incomingYahoo: makeYahooPayload({ topHoldings: yahooHoldings }),
    });

    expect(merged.topHoldings).toHaveLength(12);
    expect(merged.totalHoldingsWeightBps).toBe(10700);
    expect(merged.hasWeightOverflow).toBe(true);
    expect(merged.compositionOrigin).toBe("hybrid");
  });

  it("acota a MAX_XRAY_HOLDINGS (50) priorizando siempre las posiciones manuales y overrides", () => {
    const manualHoldings = Array.from({ length: 45 }, (_, idx) => ({
      symbol: `M${idx + 1}`,
      name: `Manual ${idx + 1}`,
      weightBps: 100,
      source: "manual" as const,
    }));
    const existing = makeExistingSnapshot({ topHoldings: manualHoldings });

    const yahooHoldings = Array.from({ length: 10 }, (_, idx) => ({
      symbol: `Y${idx + 1}`,
      name: `Yahoo ${idx + 1}`,
      weightBps: 200 + idx * 10,
    }));

    const merged = XRayCompositionMerger.merge({
      existing,
      incomingYahoo: makeYahooPayload({ topHoldings: yahooHoldings }),
    });

    expect(merged.topHoldings).toHaveLength(MAX_XRAY_HOLDINGS);
    expect(merged.topHoldings.filter((h) => h.source === "manual")).toHaveLength(
      45,
    );
    const yahooKept = merged.topHoldings
      .filter((h) => h.source === "yahoo")
      .map((h) => h.symbol);
    expect(yahooKept).toEqual(["Y10", "Y9", "Y8", "Y7", "Y6"]);
  });

  it("devuelve compositionOrigin='manual' si Yahoo llega vacío sobre un snapshot manual y 'empty' si ambos están vacíos", () => {
    const manualOnly = makeExistingSnapshot({
      yahooTicker: null,
      fetchedAt: null,
      stockBps: 10000,
      bondBps: null,
      cashBps: null,
      otherBps: null,
      assetAllocationSource: "manual",
      sectorWeights: [],
      sectorWeightsSource: "manual",
      topHoldings: [
        { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 10000, source: "manual" },
      ],
    });

    const emptyYahoo = makeYahooPayload({
      stockBps: null,
      bondBps: null,
      cashBps: null,
      otherBps: null,
      peHundredths: null,
      pbHundredths: null,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
      topHoldings: [],
      sectorWeights: [],
    });

    const mergedManual = XRayCompositionMerger.merge({
      existing: manualOnly,
      incomingYahoo: emptyYahoo,
    });
    expect(mergedManual.compositionOrigin).toBe("manual");
    expect(mergedManual.coverageStatus).toBe("partial");
    expect(mergedManual.topHoldings).toHaveLength(1);

    const mergedEmpty = XRayCompositionMerger.merge({
      existing: null,
      incomingYahoo: emptyYahoo,
    });
    expect(mergedEmpty.compositionOrigin).toBe("empty");
    expect(mergedEmpty.coverageStatus).toBe("unavailable");
  });

  it("normaliza a 10.000 bps los sectorWeights y assetAllocation entrantes de Yahoo si superan 100,00%", () => {
    const merged = XRayCompositionMerger.merge({
      existing: null,
      incomingYahoo: makeYahooPayload({
        stockBps: 9968,
        bondBps: 0,
        cashBps: 33,
        otherBps: 0,
        sectorWeights: [
          { sector: "energy", weightBps: 5512 },
          { sector: "basic_materials", weightBps: 4490 },
        ],
      }),
    });

    const sectorsTotal = merged.sectorWeights.reduce(
      (sum, item) => sum + item.weightBps,
      0,
    );
    const allocationTotal =
      (merged.stockBps ?? 0) +
      (merged.bondBps ?? 0) +
      (merged.cashBps ?? 0) +
      (merged.otherBps ?? 0);

    expect(sectorsTotal).toBe(10_000);
    expect(allocationTotal).toBe(10_000);
  });
});
