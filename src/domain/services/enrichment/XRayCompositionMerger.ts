import {
  computeXRayCompositionOrigin,
  computeXRayHoldingsTotalWeightBps,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import type {
  XRayBlockSource,
  XRayCompositionOrigin,
  XRayCoverageStatus,
} from "@/shared/contracts/enums.contract";
import {
  MAX_XRAY_HOLDINGS,
  type XRayHolding,
  type XRayHoldingInput,
  type XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import { XRayCoverageEvaluator } from "./XRayCoverageEvaluator";
import {
  normalizeHoldingSymbol,
  XRayHoldingMatcher,
} from "./XRayHoldingMatcher";
import {
  normalizeAssetAllocationToCap,
  normalizeHoldingsWeightsToCap,
  normalizeSectorWeightsToCap,
} from "./xray-weight-normalizer";

const MAX_WEIGHT_BPS = 10_000;

export interface YahooXRayIncomingPayload {
  readonly yahooTicker: string;
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
  readonly topHoldings: readonly XRayHoldingInput[];
  readonly sectorWeights: readonly XRaySectorWeight[];
}

export interface MergeXRayCompositionParams {
  readonly existing: InstrumentXRaySnapshot | null;
  readonly incomingYahoo: YahooXRayIncomingPayload;
  readonly resetManual?: boolean | undefined;
}

export interface MergedXRayCompositionResult {
  readonly yahooTicker: string;
  readonly coverageStatus: XRayCoverageStatus;
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly assetAllocationSource: XRayBlockSource;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
  readonly topHoldings: readonly XRayHolding[];
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly sectorWeightsSource: XRayBlockSource;
  readonly compositionOrigin: XRayCompositionOrigin;
  readonly totalHoldingsWeightBps: number;
  readonly hasWeightOverflow: boolean;
}

function sortHoldingsDesc(holdings: readonly XRayHolding[]): XRayHolding[] {
  return [...holdings].sort(
    (a, b) =>
      b.weightBps - a.weightBps || a.name.localeCompare(b.name, "es-ES"),
  );
}

function sortSectorWeightsDesc(
  sectors: readonly XRaySectorWeight[],
): XRaySectorWeight[] {
  return [...sectors]
    .map((item) => ({ sector: item.sector, weightBps: item.weightBps }))
    .sort(
      (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
    );
}

function mergeHoldingsPreservingManual(
  existingHoldings: readonly XRayHolding[],
  incomingYahooHoldings: readonly XRayHolding[],
): XRayHolding[] {
  const preservedManual = existingHoldings.filter(
    (item) => item.source === "manual" || item.source === "manual_override",
  );

  const matchIndex = XRayHoldingMatcher.buildIndex([
    ...preservedManual,
    ...incomingYahooHoldings,
  ]);

  const incomingByKey = new Map<string, XRayHolding>();
  for (const item of incomingYahooHoldings) {
    const key = XRayHoldingMatcher.resolveCanonicalKey(item, matchIndex);
    if (!incomingByKey.has(key)) {
      incomingByKey.set(key, item);
    }
  }

  const matchedIncomingKeys = new Set<string>();
  const keptManual: XRayHolding[] = [];

  for (const existingItem of preservedManual) {
    const key = XRayHoldingMatcher.resolveCanonicalKey(
      existingItem,
      matchIndex,
    );
    const matchedYahoo = incomingByKey.get(key);

    if (matchedYahoo !== undefined) {
      matchedIncomingKeys.add(key);
      keptManual.push({
        symbol: existingItem.symbol,
        name: existingItem.name,
        weightBps: existingItem.weightBps,
        source: "manual_override",
        yahooWeightBps: matchedYahoo.weightBps,
      });
    } else {
      keptManual.push({
        symbol: existingItem.symbol,
        name: existingItem.name,
        weightBps: existingItem.weightBps,
        source: "manual",
        yahooWeightBps: null,
      });
    }
  }

  const unmatchedYahoo: XRayHolding[] = [];
  for (const [key, yahooItem] of incomingByKey.entries()) {
    if (!matchedIncomingKeys.has(key)) {
      unmatchedYahoo.push({
        symbol: yahooItem.symbol,
        name: yahooItem.name,
        weightBps: yahooItem.weightBps,
        source: "yahoo",
        yahooWeightBps: null,
      });
    }
  }

  const prioritizedManual = sortHoldingsDesc(keptManual).slice(
    0,
    MAX_XRAY_HOLDINGS,
  );
  const remainingSlots = Math.max(
    0,
    MAX_XRAY_HOLDINGS - prioritizedManual.length,
  );
  const filledYahoo = sortHoldingsDesc(unmatchedYahoo).slice(0, remainingSlots);

  return sortHoldingsDesc([...prioritizedManual, ...filledYahoo]);
}

function hasAssetAllocationValues(
  snapshot: Pick<
    InstrumentXRaySnapshot,
    "stockBps" | "bondBps" | "cashBps" | "otherBps"
  >,
): boolean {
  return (
    snapshot.stockBps !== null ||
    snapshot.bondBps !== null ||
    snapshot.cashBps !== null ||
    snapshot.otherBps !== null
  );
}

function mergeAssetAllocation(
  existing: InstrumentXRaySnapshot | null,
  incomingYahoo: YahooXRayIncomingPayload,
  resetManual: boolean,
): {
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly assetAllocationSource: XRayBlockSource;
} {
  if (
    !resetManual &&
    existing !== null &&
    existing.assetAllocationSource === "manual" &&
    hasAssetAllocationValues(existing)
  ) {
    return {
      stockBps: existing.stockBps,
      bondBps: existing.bondBps,
      cashBps: existing.cashBps,
      otherBps: existing.otherBps,
      assetAllocationSource: "manual",
    };
  }

  return {
    ...normalizeAssetAllocationToCap({
      stockBps: incomingYahoo.stockBps,
      bondBps: incomingYahoo.bondBps,
      cashBps: incomingYahoo.cashBps,
      otherBps: incomingYahoo.otherBps,
    }),
    assetAllocationSource: "yahoo",
  };
}

function mergeSectorWeights(
  existing: InstrumentXRaySnapshot | null,
  incomingYahoo: YahooXRayIncomingPayload,
  resetManual: boolean,
): {
  readonly sectorWeights: XRaySectorWeight[];
  readonly sectorWeightsSource: XRayBlockSource;
} {
  if (
    !resetManual &&
    existing !== null &&
    existing.sectorWeightsSource === "manual" &&
    existing.sectorWeights.length > 0
  ) {
    return {
      sectorWeights: sortSectorWeightsDesc(existing.sectorWeights),
      sectorWeightsSource: "manual",
    };
  }

  return {
    sectorWeights: normalizeSectorWeightsToCap(incomingYahoo.sectorWeights),
    sectorWeightsSource: "yahoo",
  };
}

export class XRayCompositionMerger {
  static normalizeIncomingYahooHoldings(
    rawHoldings: readonly XRayHoldingInput[],
  ): XRayHolding[] {
    const normalized: XRayHolding[] = rawHoldings.map((item) => ({
      symbol: normalizeHoldingSymbol(item.symbol),
      name: item.name.trim(),
      weightBps: item.weightBps,
      source: "yahoo",
      yahooWeightBps: null,
    }));

    const index = XRayHoldingMatcher.buildIndex(normalized);
    const byKey = new Map<string, XRayHolding>();

    for (const holding of sortHoldingsDesc(normalized)) {
      const key = XRayHoldingMatcher.resolveCanonicalKey(holding, index);
      if (!byKey.has(key)) {
        byKey.set(key, holding);
      }
    }

    return normalizeHoldingsWeightsToCap(
      sortHoldingsDesc(Array.from(byKey.values())).slice(0, MAX_XRAY_HOLDINGS),
    );
  }

  static merge(params: MergeXRayCompositionParams): MergedXRayCompositionResult {
    const { existing, incomingYahoo } = params;
    const resetManual = params.resetManual === true;

    const incomingYahooHoldings =
      XRayCompositionMerger.normalizeIncomingYahooHoldings(
        incomingYahoo.topHoldings,
      );

    const topHoldings =
      resetManual || existing === null
        ? incomingYahooHoldings
        : mergeHoldingsPreservingManual(
            existing.topHoldings,
            incomingYahooHoldings,
          );

    const allocation = mergeAssetAllocation(
      existing,
      incomingYahoo,
      resetManual,
    );
    const sectors = mergeSectorWeights(existing, incomingYahoo, resetManual);

    const coverageStatus = XRayCoverageEvaluator.evaluate({
      stockBps: allocation.stockBps,
      bondBps: allocation.bondBps,
      cashBps: allocation.cashBps,
      otherBps: allocation.otherBps,
      peHundredths: incomingYahoo.peHundredths,
      pbHundredths: incomingYahoo.pbHundredths,
      topHoldings,
      sectorWeights: sectors.sectorWeights,
    });

    const compositionOrigin = computeXRayCompositionOrigin({
      stockBps: allocation.stockBps,
      bondBps: allocation.bondBps,
      cashBps: allocation.cashBps,
      otherBps: allocation.otherBps,
      assetAllocationSource: allocation.assetAllocationSource,
      topHoldings,
      sectorWeights: sectors.sectorWeights,
      sectorWeightsSource: sectors.sectorWeightsSource,
    });

    const totalHoldingsWeightBps =
      computeXRayHoldingsTotalWeightBps(topHoldings);

    return {
      yahooTicker: incomingYahoo.yahooTicker,
      coverageStatus,
      stockBps: allocation.stockBps,
      bondBps: allocation.bondBps,
      cashBps: allocation.cashBps,
      otherBps: allocation.otherBps,
      assetAllocationSource: allocation.assetAllocationSource,
      peHundredths: incomingYahoo.peHundredths,
      pbHundredths: incomingYahoo.pbHundredths,
      peCategoryHundredths: incomingYahoo.peCategoryHundredths,
      pbCategoryHundredths: incomingYahoo.pbCategoryHundredths,
      topHoldings,
      sectorWeights: sectors.sectorWeights,
      sectorWeightsSource: sectors.sectorWeightsSource,
      compositionOrigin,
      totalHoldingsWeightBps,
      hasWeightOverflow: totalHoldingsWeightBps > MAX_WEIGHT_BPS,
    };
  }

  static restoreHoldingToYahoo(holding: XRayHolding): XRayHolding {
    if (
      holding.source === "manual_override" &&
      holding.yahooWeightBps !== null
    ) {
      return {
        symbol: holding.symbol,
        name: holding.name,
        weightBps: holding.yahooWeightBps,
        source: "yahoo",
        yahooWeightBps: null,
      };
    }

    return {
      symbol: holding.symbol,
      name: holding.name,
      weightBps: holding.weightBps,
      source: holding.source,
      yahooWeightBps: holding.yahooWeightBps,
    };
  }
}
