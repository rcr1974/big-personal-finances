import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import type {
  XRayOverlapExclusionReason,
  XRayOverlapResponseDto,
} from "@/shared/contracts/xray.contract";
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

function hasUsableXRayData(snapshot: InstrumentXRaySnapshot): boolean {
  return snapshot.topHoldings.length > 0 || snapshot.sectorWeights.length > 0;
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
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: "zero_portfolio_value",
        portfolioValueCents: 0,
      },
    };
  }
  return { ok: true, valueCents: value };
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

  const pendingCovered: {
    readonly instrument: XRayOverlapCandidateInstrument;
    readonly snapshot: InstrumentXRaySnapshot;
    readonly portfolioValueCents: number | null;
    readonly rawWeight: bigint;
  }[] = [];
  const excluded: ExcludedInstrumentEntry[] = [];

  let totalPortfolioBigInt = 0n;
  let coveredPortfolioBigInt = 0n;

  for (const instrument of candidates) {
    let portfolioValueCents: number | null = null;
    if (mode === "portfolio_weighted") {
      const valueCheck = evaluatePortfolioValue(
        instrument,
        portfolioValuesByVehicleId,
      );
      if (!valueCheck.ok) {
        excluded.push(valueCheck.excluded);
        continue;
      }
      portfolioValueCents = valueCheck.valueCents;
      totalPortfolioBigInt += BigInt(portfolioValueCents);
    }

    const snapshot = snapshotsByInstrumentId.get(instrument.id);
    if (snapshot === undefined) {
      excluded.push({
        instrumentId: instrument.id,
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: "no_snapshot",
        portfolioValueCents,
      });
      continue;
    }

    if (!hasUsableXRayData(snapshot)) {
      excluded.push({
        instrumentId: instrument.id,
        instrumentName: instrument.name,
        yahooTicker: instrument.yahooTicker,
        reason: "no_xray_data",
        portfolioValueCents,
      });
      continue;
    }

    if (portfolioValueCents !== null) {
      coveredPortfolioBigInt += BigInt(portfolioValueCents);
    }

    pendingCovered.push({
      instrument,
      snapshot,
      portfolioValueCents,
      rawWeight:
        portfolioValueCents !== null ? BigInt(portfolioValueCents) : 1n,
    });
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
        instrumentName: entry.instrumentName,
        yahooTicker: entry.yahooTicker,
        coverageStatus: entry.snapshot.coverageStatus,
        weightBps: entry.weightBps,
        portfolioValueCents: entry.portfolioValueCents,
        fetchedAt: entry.snapshot.fetchedAt,
      })),
      excludedInstruments: excluded,
      overlappingCompaniesCount,
      top5CombinedWeightBps,
      holdings,
      aggregatedSectors,
      pairOverlaps,
    };
  }
}
