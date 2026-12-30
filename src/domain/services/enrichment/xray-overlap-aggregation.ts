import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type {
  XRayHoldingSource,
  XRaySector,
} from "@/shared/contracts/enums.contract";
import {
  MAX_XRAY_OVERLAP_COMBINED_HOLDINGS,
  type XRayOverlapResponseDto,
  type XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import {
  XRayHoldingMatcher,
  type XRayHoldingMatchIndex,
} from "./XRayHoldingMatcher";
import { classifyPairOverlapLevel } from "./xray-overlap-helpers";

const TOP_CONCENTRATION_LIMIT = 5;
const BPS_SCALE = 10_000n;
const HALF_BPS_SCALE = 5_000n;

const HOLDING_SOURCE_PRIORITY: Readonly<Record<XRayHoldingSource, number>> = {
  yahoo: 0,
  manual: 1,
  manual_override: 2,
};

export interface CoveredInstrumentSummary {
  readonly instrumentId: string;
  readonly vehicleId: string | null;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly snapshot: InstrumentXRaySnapshot;
  readonly weightBps: number;
}

interface CanonicalHoldingEntry {
  readonly symbol: string | null;
  readonly name: string;
  readonly weightBps: number;
  readonly source: XRayHoldingSource;
}

interface HoldingAccumulator {
  readonly canonicalKey: string;
  symbol: string | null;
  name: string;
  weightedProductSum: bigint;
  readonly breakdown: {
    readonly instrumentId: string;
    readonly instrumentName: string;
    readonly yahooTicker: string | null;
    readonly instrumentWeightBps: number;
    readonly source: XRayHoldingSource;
  }[];
}

function mergeHoldingSource(
  left: XRayHoldingSource,
  right: XRayHoldingSource,
): XRayHoldingSource {
  return HOLDING_SOURCE_PRIORITY[right] > HOLDING_SOURCE_PRIORITY[left]
    ? right
    : left;
}

function buildCanonicalHoldingMap(
  snapshot: InstrumentXRaySnapshot,
  matchIndex: XRayHoldingMatchIndex,
): Map<string, CanonicalHoldingEntry> {
  const byKey = new Map<string, CanonicalHoldingEntry>();
  for (const holding of snapshot.topHoldings) {
    const key = XRayHoldingMatcher.resolveCanonicalKey(holding, matchIndex);
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, {
        symbol: holding.symbol,
        name: holding.name,
        weightBps: holding.weightBps,
        source: holding.source,
      });
    } else {
      const promoteSymbol = existing.symbol === null && holding.symbol !== null;
      byKey.set(key, {
        symbol: promoteSymbol ? holding.symbol : existing.symbol,
        name: promoteSymbol ? holding.name : existing.name,
        weightBps: Math.min(10_000, existing.weightBps + holding.weightBps),
        source: mergeHoldingSource(existing.source, holding.source),
      });
    }
  }
  return byKey;
}

function formatCombinedHoldingRows(
  accumulators: ReadonlyMap<string, HoldingAccumulator>,
): XRayOverlapResponseDto["holdings"] {
  return Array.from(accumulators.values())
    .map((acc) => {
      const rounded = Number(
        (acc.weightedProductSum + HALF_BPS_SCALE) / BPS_SCALE,
      );
      const breakdown = [...acc.breakdown].sort(
        (a, b) =>
          b.instrumentWeightBps - a.instrumentWeightBps ||
          a.instrumentName.localeCompare(b.instrumentName, "es-ES"),
      );
      return {
        canonicalKey: acc.canonicalKey,
        symbol: acc.symbol,
        name: acc.name,
        instrumentsCount: breakdown.length,
        combinedWeightBps: Math.min(10_000, rounded),
        breakdown,
      };
    })
    .sort(
      (a, b) =>
        b.combinedWeightBps - a.combinedWeightBps ||
        b.instrumentsCount - a.instrumentsCount ||
        a.name.localeCompare(b.name, "es-ES"),
    );
}

export function aggregateOverlapHoldings(
  covered: readonly CoveredInstrumentSummary[],
): {
  readonly holdings: XRayOverlapResponseDto["holdings"];
  readonly totalHoldingsCount: number;
  readonly overlappingCompaniesCount: number;
  readonly top5CombinedWeightBps: number;
  readonly holdingsMapsByInstrumentId: Map<
    string,
    Map<string, CanonicalHoldingEntry>
  >;
} {
  const universeHoldings = covered.flatMap(
    (entry) => entry.snapshot.topHoldings,
  );
  const matchIndex = XRayHoldingMatcher.buildIndex(universeHoldings);

  const accumulators = new Map<string, HoldingAccumulator>();
  const holdingsMapsByInstrumentId = new Map<
    string,
    Map<string, CanonicalHoldingEntry>
  >();

  for (const entry of covered) {
    const canonicalMap = buildCanonicalHoldingMap(entry.snapshot, matchIndex);
    holdingsMapsByInstrumentId.set(entry.instrumentId, canonicalMap);
    const instWeight = BigInt(entry.weightBps);

    for (const [canonicalKey, holding] of canonicalMap.entries()) {
      let acc = accumulators.get(canonicalKey);
      if (acc === undefined) {
        acc = {
          canonicalKey,
          symbol: holding.symbol,
          name: holding.name,
          weightedProductSum: 0n,
          breakdown: [],
        };
        accumulators.set(canonicalKey, acc);
      } else if (acc.symbol === null && holding.symbol !== null) {
        acc.symbol = holding.symbol;
        acc.name = holding.name;
      }

      acc.weightedProductSum += instWeight * BigInt(holding.weightBps);
      acc.breakdown.push({
        instrumentId: entry.instrumentId,
        instrumentName: entry.instrumentName,
        yahooTicker: entry.yahooTicker,
        instrumentWeightBps: holding.weightBps,
        source: holding.source,
      });
    }
  }

  const allRows = formatCombinedHoldingRows(accumulators);
  const totalHoldingsCount = allRows.length;
  const overlappingCompaniesCount = allRows.filter(
    (row) => row.instrumentsCount >= 2,
  ).length;
  const holdings = allRows.slice(0, MAX_XRAY_OVERLAP_COMBINED_HOLDINGS);
  const top5CombinedWeightBps = Math.min(
    10_000,
    holdings
      .slice(0, TOP_CONCENTRATION_LIMIT)
      .reduce((sum, row) => sum + row.combinedWeightBps, 0),
  );

  return {
    holdings,
    totalHoldingsCount,
    overlappingCompaniesCount,
    top5CombinedWeightBps,
    holdingsMapsByInstrumentId,
  };
}

export function aggregateOverlapSectors(
  covered: readonly CoveredInstrumentSummary[],
): XRaySectorWeight[] {
  const sectorProducts = new Map<XRaySector, bigint>();

  for (const entry of covered) {
    const instWeight = BigInt(entry.weightBps);
    for (const sw of entry.snapshot.sectorWeights) {
      const current = sectorProducts.get(sw.sector) ?? 0n;
      sectorProducts.set(sw.sector, current + instWeight * BigInt(sw.weightBps));
    }
  }

  const aggregated: XRaySectorWeight[] = [];
  for (const [sector, productSum] of sectorProducts.entries()) {
    const weightBps = Math.min(
      10_000,
      Number((productSum + HALF_BPS_SCALE) / BPS_SCALE),
    );
    if (weightBps >= 1) {
      aggregated.push({ sector, weightBps });
    }
  }

  return aggregated.sort(
    (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
  );
}

export function computePairwiseOverlaps(
  covered: readonly CoveredInstrumentSummary[],
  holdingsMapsByInstrumentId: ReadonlyMap<
    string,
    Map<string, CanonicalHoldingEntry>
  >,
): XRayOverlapResponseDto["pairOverlaps"] {
  const withHoldings = covered.filter(
    (entry) => (holdingsMapsByInstrumentId.get(entry.instrumentId)?.size ?? 0) > 0,
  );
  const pairs: XRayOverlapResponseDto["pairOverlaps"] = [];

  for (let i = 0; i < withHoldings.length; i += 1) {
    const left = withHoldings[i];
    if (left === undefined) continue;
    const leftMap = holdingsMapsByInstrumentId.get(left.instrumentId);
    if (leftMap === undefined) continue;

    for (let j = i + 1; j < withHoldings.length; j += 1) {
      const right = withHoldings[j];
      if (right === undefined) continue;
      const rightMap = holdingsMapsByInstrumentId.get(right.instrumentId);
      if (rightMap === undefined) continue;

      let commonHoldingsCount = 0;
      let minOverlapBps = 0;
      for (const [key, leftHolding] of leftMap.entries()) {
        const rightHolding = rightMap.get(key);
        if (rightHolding !== undefined) {
          commonHoldingsCount += 1;
          minOverlapBps += Math.min(
            leftHolding.weightBps,
            rightHolding.weightBps,
          );
        }
      }

      const clampedOverlap = Math.min(10_000, minOverlapBps);
      pairs.push({
        instrumentAId: left.instrumentId,
        instrumentAName: left.instrumentName,
        instrumentBId: right.instrumentId,
        instrumentBName: right.instrumentName,
        commonHoldingsCount,
        minOverlapBps: clampedOverlap,
        level: classifyPairOverlapLevel(clampedOverlap),
      });
    }
  }

  return pairs.sort(
    (a, b) =>
      b.minOverlapBps - a.minOverlapBps ||
      b.commonHoldingsCount - a.commonHoldingsCount ||
      a.instrumentAName.localeCompare(b.instrumentAName, "es-ES") ||
      a.instrumentBName.localeCompare(b.instrumentBName, "es-ES"),
  );
}
