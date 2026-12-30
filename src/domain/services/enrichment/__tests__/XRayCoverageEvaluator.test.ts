import { describe, expect, it } from "vitest";
import { XRayCoverageEvaluator } from "@/domain/services/enrichment/XRayCoverageEvaluator";

const EMPTY_XRAY = {
  stockBps: null,
  bondBps: null,
  cashBps: null,
  otherBps: null,
  peHundredths: null,
  pbHundredths: null,
  topHoldings: [],
  sectorWeights: [],
} as const;

describe("XRayCoverageEvaluator", () => {
  it("devuelve 'full' cuando existen reparto de activos, sectores y Top 10 posiciones", () => {
    const status = XRayCoverageEvaluator.evaluate({
      ...EMPTY_XRAY,
      stockBps: 9850,
      cashBps: 150,
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 450 }],
      sectorWeights: [{ sector: "technology", weightBps: 2600 }],
    });

    expect(status).toBe("full");
  });

  it("devuelve 'partial' cuando falta Top 10 pero hay sectores o reparto de activos", () => {
    const status = XRayCoverageEvaluator.evaluate({
      ...EMPTY_XRAY,
      stockBps: 9900,
      bondBps: 0,
      sectorWeights: [{ sector: "technology", weightBps: 2650 }],
      peHundredths: 2140,
    });

    expect(status).toBe("partial");
  });

  it("devuelve 'partial' cuando solo existe valoración agregada (PER o P/B)", () => {
    expect(
      XRayCoverageEvaluator.evaluate({
        ...EMPTY_XRAY,
        peHundredths: 1980,
      }),
    ).toBe("partial");

    expect(
      XRayCoverageEvaluator.evaluate({
        ...EMPTY_XRAY,
        pbHundredths: 320,
      }),
    ).toBe("partial");
  });

  it("devuelve 'partial' cuando solo hay Top 10 pero sin sectores ni reparto", () => {
    const status = XRayCoverageEvaluator.evaluate({
      ...EMPTY_XRAY,
      topHoldings: [{ symbol: "MSFT", name: "Microsoft Corp.", weightBps: 500 }],
    });

    expect(status).toBe("partial");
  });

  it("devuelve 'unavailable' para un fondo UCITS europeo sin ningún bloque X-Ray", () => {
    const status = XRayCoverageEvaluator.evaluate(EMPTY_XRAY);
    expect(status).toBe("unavailable");
  });

  it("evalúa composiciones manuales sin métricas de valoración y expone hasUsableOverlapData", () => {
    expect(
      XRayCoverageEvaluator.evaluate({
        stockBps: 9850,
        bondBps: null,
        cashBps: 150,
        otherBps: null,
        topHoldings: [
          { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 10000, source: "manual" },
        ],
        sectorWeights: [{ sector: "technology", weightBps: 10000 }],
      }),
    ).toBe("full");

    expect(
      XRayCoverageEvaluator.hasUsableOverlapData({
        topHoldings: [{ symbol: "ASML", name: "ASML", weightBps: 10000 }],
        sectorWeights: [],
      }),
    ).toBe(true);
    expect(
      XRayCoverageEvaluator.hasUsableOverlapData({
        topHoldings: [],
        sectorWeights: [{ sector: "technology", weightBps: 5000 }],
      }),
    ).toBe(true);
    expect(
      XRayCoverageEvaluator.hasUsableOverlapData({
        topHoldings: [],
        sectorWeights: [],
      }),
    ).toBe(false);
  });
});
