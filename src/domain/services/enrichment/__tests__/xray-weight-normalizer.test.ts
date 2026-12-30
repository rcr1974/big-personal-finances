import { describe, expect, it } from "vitest";
import {
  normalizeAssetAllocationToCap,
  normalizeBpsVectorToCap,
  normalizeHoldingsWeightsToCap,
  normalizeSectorWeightsToCap,
} from "@/domain/services/enrichment/xray-weight-normalizer";
import type { XRaySectorWeight } from "@/shared/contracts/xray.contract";

describe("xray-weight-normalizer", () => {
  it("mantiene intactos vectores cuya suma es <= 10.000 bps (no escala al alza)", () => {
    expect(normalizeBpsVectorToCap([])).toEqual([]);
    expect(normalizeBpsVectorToCap([2450, 1580, 1120])).toEqual([
      2450, 1580, 1120,
    ]);
    expect(normalizeBpsVectorToCap([5000, 5000])).toEqual([5000, 5000]);
  });

  it("normaliza proporcionalmente con método de resto mayor cuando la suma supera 10.000 bps por redondeo", () => {
    // 11 sectores tipo fondo activo con deriva de +2 bps por redondeo de Yahoo/Morningstar
    const weights = [4834, 2586, 1455, 561, 252, 147, 85, 82]; // suma = 10002
    const normalized = normalizeBpsVectorToCap(weights);

    expect(normalized.reduce((acc, value) => acc + value, 0)).toBe(10_000);
    expect(normalized).toEqual([4833, 2585, 1455, 561, 252, 147, 85, 82]);
  });

  it("escala proporcionalmente desbordamientos grandes manteniendo suma exacta 10.000 bps", () => {
    expect(normalizeBpsVectorToCap([6000, 6000])).toEqual([5000, 5000]);
    expect(normalizeBpsVectorToCap([9999, 9999, 1])).toEqual([5000, 5000, 0]);
  });

  it("normaliza sectorWeights a <= 10.000 bps, descarta ceros tras escalado y ordena descendente", () => {
    const raw: XRaySectorWeight[] = [
      { sector: "energy", weightBps: 5512 },
      { sector: "basic_materials", weightBps: 1485 },
      { sector: "consumer_defensive", weightBps: 710 },
      { sector: "consumer_cyclical", weightBps: 650 },
      { sector: "financial_services", weightBps: 420 },
      { sector: "industrials", weightBps: 410 },
      { sector: "realestate", weightBps: 250 },
      { sector: "utilities", weightBps: 210 },
      { sector: "communication_services", weightBps: 160 },
      { sector: "healthcare", weightBps: 105 },
      { sector: "technology", weightBps: 90 },
    ]; // suma = 10002

    const normalized = normalizeSectorWeightsToCap(raw);
    const total = normalized.reduce((acc, item) => acc + item.weightBps, 0);

    expect(total).toBe(10_000);
    expect(normalized.every((item) => item.weightBps >= 1)).toBe(true);
    expect(normalized[0]?.sector).toBe("energy");
  });

  it("elimina sectores reducidos a 0 bps cuando hay sobreexposición extrema", () => {
    const normalized = normalizeSectorWeightsToCap([
      { sector: "energy", weightBps: 9999 },
      { sector: "basic_materials", weightBps: 9999 },
      { sector: "technology", weightBps: 1 },
    ]);

    expect(normalized).toEqual([
      { sector: "basic_materials", weightBps: 5000 },
      { sector: "energy", weightBps: 5000 },
    ]);
  });

  it("normaliza assetAllocation solo cuando supera 10.000 bps, preservando null y 0", () => {
    const intact = normalizeAssetAllocationToCap({
      stockBps: 8500,
      bondBps: 0,
      cashBps: 1200,
      otherBps: null,
    });
    expect(intact).toEqual({
      stockBps: 8500,
      bondBps: 0,
      cashBps: 1200,
      otherBps: null,
    });

    const capped = normalizeAssetAllocationToCap({
      stockBps: 9968,
      bondBps: 0,
      cashBps: 33,
      otherBps: null,
    });
    expect(capped).toEqual({
      stockBps: 9967,
      bondBps: 0,
      cashBps: 33,
      otherBps: null,
    });
    expect(
      (capped.stockBps ?? 0) +
        (capped.bondBps ?? 0) +
        (capped.cashBps ?? 0) +
        (capped.otherBps ?? 0),
    ).toBe(10_000);
  });

  it("normaliza pesos de holdings cuando superan 10.000 bps y mantiene intactos los <= 10.000", () => {
    const normal = normalizeHoldingsWeightsToCap([
      { name: "SLB Ltd", weightBps: 595 },
      { name: "Glencore PLC", weightBps: 497 },
    ]);
    expect(normal).toEqual([
      { name: "SLB Ltd", weightBps: 595 },
      { name: "Glencore PLC", weightBps: 497 },
    ]);

    const capped = normalizeHoldingsWeightsToCap([
      { name: "A", weightBps: 5001 },
      { name: "B", weightBps: 5000 },
    ]);
    expect(capped).toEqual([
      { name: "A", weightBps: 5000 },
      { name: "B", weightBps: 5000 },
    ]);
  });
});
