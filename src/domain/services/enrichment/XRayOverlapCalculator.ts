import {
  computeXRayCompositionOrigin,
  computeXRayHoldingsTotalWeightBps,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import type {
  XRayOverlapExclusionReason,
  XRayOverlapResponseDto,
} from "@/shared/contracts/xray.contract";
import { XRayCoverageEvaluator } from "./XRayCoverageEvaluator";
import {
  aggregateOverlapHoldings,
  aggregateOverlapSectors,
  computePairwiseOverlaps,
  type CoveredInstrumentSummary,
} from "./xray-overlap-aggregation";
import {
  computeRatioBps,
  distributeWeightsBpsExact,
} from "./xray-overlap-helpers";

const MAX_WEIGHT_BPS = 10_000;

export interface XRayOverlapCandidateInstrument {
  readonly id: string;
  readonly name: string;
  readonly yahooTicker: string | null;
  readonly isBenchmark: boolean;
  readonly linkedVehicleId: string | null;
}

export interface CalculateXRayOverlapParams {
  readonly scope: MarketDataScope;
  readonly mode: XRayOverlapMode;
  readonly instruments: readonly XRayOverlapCandidateInstrument[];
  readonly snapshotsByInstrumentId: ReadonlyMap<string, InstrumentXRaySnapshot>;
  readonly portfolioValuesByVehicleId?: ReadonlyMap<string, number> | undefined;
  readonly selectedInstrumentIds?: readonly string[] | undefined;
}

interface CoveredInstrumentEntry extends CoveredInstrumentSummary {
  readonly portfolioValueCents: number | null;
}

interface ExcludedInstrumentEntry {
  readonly instrumentId: string;
  readonly vehicleId: string | null;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly reason: XRayOverlapExclusionReason;
  readonly portfolioValueCents: number | null;
}

function selectCandidateInstruments(
  instruments: readonly XRayOverlapCandidateInstrument[],
  selectedInstrumentIds: readonly string[] | undefined,
): readonly XRayOverlapCandidateInstrument[] {
  if (selectedInstrumentIds !== undefined && selectedInstrumentIds.length > 0) {
    const allowed = new Set(selectedInstrumentIds);
    return instruments.filter((item) => allowed.has(item.id));
  }
  return instruments.filter((item) => !item.isBenchmark);
}

function evaluatePortfolioValue(
  instrument: XRayOverlapCandidateInstrument,
  portfolioValuesByVehicleId: ReadonlyMap<string, number>,
):
  | { readonly ok: true; readonly valueCents: number }
  | { readonly ok: false; readonly excluded: ExcludedInstrumentEntry } {
  if (instrument.linkedVehicleId === null) {
    return {
      ok: false,
      excluded: {
        instrumentId: instrument.id,
        vehicleId: null,
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: "not_linked_vehicle",
        portfolioValueCents: null,
      },
    };
  }
  const value = portfolioValuesByVehicleId.get(instrument.linkedVehicleId) ?? 0;
  if (value <= 0) {
    return {
      ok: false,
      excluded: {
        instrumentId: instrument.id,
        vehicleId: instrument.linkedVehicleId,
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: "zero_portfolio_value",
        portfolioValueCents: 0,
      },
    };
  }
  return { ok: true, valueCents: value };
}

interface PendingCoveredCandidate {
  readonly instrument: XRayOverlapCandidateInstrument;
  readonly snapshot: InstrumentXRaySnapshot;
  readonly portfolioValueCents: number | null;
  readonly rawWeight: bigint;
}

type EvaluatedCandidate =
  | {
      readonly kind: "covered";
      readonly entry: PendingCoveredCandidate;
      readonly portfolioValueCents: number | null;
    }
  | {
      readonly kind: "excluded";
      readonly entry: ExcludedInstrumentEntry;
      readonly portfolioValueCents: number | null;
    };

function evaluateCandidateEntry(params: {
  readonly instrument: XRayOverlapCandidateInstrument;
  readonly mode: XRayOverlapMode;
  readonly snapshotsByInstrumentId: ReadonlyMap<string, InstrumentXRaySnapshot>;
  readonly portfolioValuesByVehicleId: ReadonlyMap<string, number>;
}): EvaluatedCandidate {
  const {
    instrument,
    mode,
    snapshotsByInstrumentId,
    portfolioValuesByVehicleId,
  } = params;

  let portfolioValueCents: number | null = null;
  if (mode === "portfolio_weighted") {
    const valueCheck = evaluatePortfolioValue(
      instrument,
      portfolioValuesByVehicleId,
    );
    if (!valueCheck.ok) {
      return {
        kind: "excluded",
        entry: valueCheck.excluded,
        portfolioValueCents: null,
      };
    }
    portfolioValueCents = valueCheck.valueCents;
  }

  const snapshot = snapshotsByInstrumentId.get(instrument.id);
  if (
    snapshot === undefined ||
    !XRayCoverageEvaluator.hasUsableOverlapData(snapshot)
  ) {
    return {
      kind: "excluded",
      portfolioValueCents,
      entry: {
        instrumentId: instrument.id,
        vehicleId: instrument.linkedVehicleId,
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: snapshot === undefined ? "no_snapshot" : "no_xray_data",
        portfolioValueCents,
      },
    };
  }

  return {
    kind: "covered",
    portfolioValueCents,
    entry: {
      instrument,
      snapshot,
      portfolioValueCents,
      rawWeight:
        portfolioValueCents !== null ? BigInt(portfolioValueCents) : 1n,
    },
  };
}

function classifyCandidates(params: {
  readonly candidates: readonly XRayOverlapCandidateInstrument[];
  readonly mode: XRayOverlapMode;
  readonly snapshotsByInstrumentId: ReadonlyMap<string, InstrumentXRaySnapshot>;
  readonly portfolioValuesByVehicleId: ReadonlyMap<string, number>;
}): {
  readonly covered: CoveredInstrumentEntry[];
  readonly excluded: ExcludedInstrumentEntry[];
  readonly totalPortfolioValueCents: number | null;
  readonly coveredPortfolioValueCents: number | null;
  readonly coverageBps: number;
} {
  const {
    candidates,
    mode,
    snapshotsByInstrumentId,
    portfolioValuesByVehicleId,
  } = params;

  const pendingCovered: PendingCoveredCandidate[] = [];
  const excluded: ExcludedInstrumentEntry[] = [];
  let totalPortfolioBigInt = 0n;
  let coveredPortfolioBigInt = 0n;

  for (const instrument of candidates) {
    const evaluated = evaluateCandidateEntry({
      instrument,
      mode,
      snapshotsByInstrumentId,
      portfolioValuesByVehicleId,
    });
    if (evaluated.portfolioValueCents !== null) {
      totalPortfolioBigInt += BigInt(evaluated.portfolioValueCents);
    }
    if (evaluated.kind === "excluded") {
      excluded.push(evaluated.entry);
      continue;
    }
    if (evaluated.portfolioValueCents !== null) {
      coveredPortfolioBigInt += BigInt(evaluated.portfolioValueCents);
    }
    pendingCovered.push(evaluated.entry);
  }

  const weightsMap = distributeWeightsBpsExact(
    pendingCovered.map((item) => ({
      id: item.instrument.id,
      rawWeight: item.rawWeight,
    })),
  );

  const covered: CoveredInstrumentEntry[] = pendingCovered
    .map((item) => ({
      instrumentId: item.instrument.id,
      vehicleId: item.snapshot.vehicleId ?? item.instrument.linkedVehicleId,
      instrumentName: item.instrument.name,
      yahooTicker: item.instrument.yahooTicker,
      snapshot: item.snapshot,
      portfolioValueCents: item.portfolioValueCents,
      weightBps: weightsMap.get(item.instrument.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.weightBps - a.weightBps ||
        a.instrumentName.localeCompare(b.instrumentName, "es-ES"),
    );

  const coverageBps =
    mode === "portfolio_weighted"
      ? computeRatioBps(coveredPortfolioBigInt, totalPortfolioBigInt)
      : computeRatioBps(BigInt(covered.length), BigInt(candidates.length));

  return {
    covered,
    excluded,
    totalPortfolioValueCents:
      mode === "portfolio_weighted" ? Number(totalPortfolioBigInt) : null,
    coveredPortfolioValueCents:
      mode === "portfolio_weighted" ? Number(coveredPortfolioBigInt) : null,
    coverageBps,
  };
}

export class XRayOverlapCalculator {
  static calculate(params: CalculateXRayOverlapParams): XRayOverlapResponseDto {
    const candidates = selectCandidateInstruments(
      params.instruments,
      params.selectedInstrumentIds,
    );
    const {
      covered,
      excluded,
      totalPortfolioValueCents,
      coveredPortfolioValueCents,
      coverageBps,
    } = classifyCandidates({
      candidates,
      mode: params.mode,
      snapshotsByInstrumentId: params.snapshotsByInstrumentId,
      portfolioValuesByVehicleId:
        params.portfolioValuesByVehicleId ?? new Map<string, number>(),
    });

    const {
      holdings,
      totalHoldingsCount,
      overlappingCompaniesCount,
      top5CombinedWeightBps,
      holdingsMapsByInstrumentId,
    } = aggregateOverlapHoldings(covered);

    const aggregatedSectors = aggregateOverlapSectors(covered);
    const pairOverlaps = computePairwiseOverlaps(
      covered,
      holdingsMapsByInstrumentId,
    );

    return {
      scope: params.scope,
      mode: params.mode,
      coverageBps,
      totalPortfolioValueCents,
      coveredPortfolioValueCents,
      coveredInstruments: covered.map((entry) => ({
        instrumentId: entry.instrumentId,
        vehicleId: entry.vehicleId,
        instrumentName: entry.instrumentName,
        yahooTicker: entry.yahooTicker,
        coverageStatus: entry.snapshot.coverageStatus,
        compositionOrigin: computeXRayCompositionOrigin(entry.snapshot),
        holdingsCount: entry.snapshot.topHoldings.length,
        hasWeightOverflow:
          computeXRayHoldingsTotalWeightBps(entry.snapshot.topHoldings) >
          MAX_WEIGHT_BPS,
        weightBps: entry.weightBps,
        portfolioValueCents: entry.portfolioValueCents,
        fetchedAt: entry.snapshot.fetchedAt,
        updatedAt: entry.snapshot.updatedAt,
      })),
      excludedInstruments: excluded,
      overlappingCompaniesCount,
      top5CombinedWeightBps,
      totalHoldingsCount,
      holdings,
      aggregatedSectors,
      pairOverlaps,
    };
  }
}
