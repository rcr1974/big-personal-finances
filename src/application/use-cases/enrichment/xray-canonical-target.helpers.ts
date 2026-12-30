import {
  createInstrumentXRaySnapshot,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import { XRayCoverageEvaluator } from "@/domain/services/enrichment/XRayCoverageEvaluator";
import { XRayHoldingMatcher } from "@/domain/services/enrichment/XRayHoldingMatcher";
import type {
  XRayBlockSource,
  XRaySector,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import type {
  ParsedSaveManualXRayCompositionInput,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

const MAX_WEIGHT_BPS = 10_000;

export interface CanonicalXRayTarget {
  readonly requestedScope: XRaySnapshotScope;
  readonly requestedTargetId: string;
  readonly canonicalScope: XRaySnapshotScope;
  readonly canonicalTargetId: string;
  readonly vehicleId: string | null;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly displayName: string;
  readonly yahooTicker: string | null;
}

export interface ResolveCanonicalXRayTargetDeps {
  readonly vehicles?: Pick<VehicleRepository, "findById"> | undefined;
  readonly analysisInstruments?:
    | Pick<AnalysisInstrumentRepository, "findById">
    | undefined;
  readonly watchlistInstruments?:
    | Pick<WatchlistInstrumentRepository, "findById">
    | undefined;
}

export async function resolveCanonicalXRayTarget(params: {
  readonly scope: XRaySnapshotScope;
  readonly userId: string;
  readonly targetId: string;
  readonly deps: ResolveCanonicalXRayTargetDeps;
}): Promise<CanonicalXRayTarget> {
  const { scope, userId, targetId, deps } = params;

  if (scope === "vehicle") {
    const vehicle =
      deps.vehicles !== undefined
        ? await deps.vehicles.findById(userId, targetId)
        : null;
    if (vehicle === null) {
      throw new NotFoundError("Vehículo no encontrado.", {
        scope,
        vehicleId: targetId,
      });
    }
    return {
      requestedScope: "vehicle",
      requestedTargetId: vehicle.id,
      canonicalScope: "vehicle",
      canonicalTargetId: vehicle.id,
      vehicleId: vehicle.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      displayName: vehicle.name,
      yahooTicker: vehicle.yahooTicker,
    };
  }

  if (scope === "analysis") {
    const instrument =
      deps.analysisInstruments !== undefined
        ? await deps.analysisInstruments.findById(userId, targetId)
        : null;
    if (instrument === null) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        scope,
        instrumentId: targetId,
      });
    }

    if (
      typeof instrument.linkedVehicleId === "string" &&
      instrument.linkedVehicleId.length > 0
    ) {
      return {
        requestedScope: "analysis",
        requestedTargetId: instrument.id,
        canonicalScope: "vehicle",
        canonicalTargetId: instrument.linkedVehicleId,
        vehicleId: instrument.linkedVehicleId,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        displayName: instrument.name,
        yahooTicker: instrument.yahooTicker,
      };
    }

    return {
      requestedScope: "analysis",
      requestedTargetId: instrument.id,
      canonicalScope: "analysis",
      canonicalTargetId: instrument.id,
      vehicleId: null,
      analysisInstrumentId: instrument.id,
      watchlistInstrumentId: null,
      displayName: instrument.name,
      yahooTicker: instrument.yahooTicker,
    };
  }

  const instrument =
    deps.watchlistInstruments !== undefined
      ? await deps.watchlistInstruments.findById(userId, targetId)
      : null;
  if (instrument === null) {
    throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
      scope,
      instrumentId: targetId,
    });
  }

  return {
    requestedScope: "watchlist",
    requestedTargetId: instrument.id,
    canonicalScope: "watchlist",
    canonicalTargetId: instrument.id,
    vehicleId: null,
    analysisInstrumentId: null,
    watchlistInstrumentId: instrument.id,
    displayName: instrument.name,
    yahooTicker: instrument.yahooTicker,
  };
}

function assertValidManualHoldings(
  topHoldings: ParsedSaveManualXRayCompositionInput["topHoldings"],
): void {
  const duplicateKeys =
    XRayHoldingMatcher.findDuplicateCanonicalKeys(topHoldings);
  if (duplicateKeys.length > 0) {
    throw new ValidationError(
      `Hay posiciones duplicadas en la composición (${duplicateKeys.join(", ")}).`,
      { field: "topHoldings", duplicateKeys },
    );
  }

  const totalHoldingsWeightBps = topHoldings.reduce(
    (sum, item) => sum + item.weightBps,
    0,
  );
  if (totalHoldingsWeightBps > MAX_WEIGHT_BPS) {
    throw new ValidationError(
      "La suma de pesos de las posiciones no puede superar el 100,00%.",
      { field: "topHoldings", totalHoldingsWeightBps },
    );
  }
}

function assertValidAssetAllocation(
  allocation: ParsedSaveManualXRayCompositionInput["assetAllocation"],
): void {
  if (allocation === undefined || allocation === null) {
    return;
  }
  const sum =
    (allocation.stockBps ?? 0) +
    (allocation.bondBps ?? 0) +
    (allocation.cashBps ?? 0) +
    (allocation.otherBps ?? 0);
  if (sum > MAX_WEIGHT_BPS) {
    throw new ValidationError(
      "La suma del reparto por clase de activo no puede superar el 100,00%.",
      { field: "assetAllocation", totalBps: sum },
    );
  }
}

function assertValidSectorWeights(
  sectors: readonly XRaySectorWeight[] | undefined,
): void {
  if (sectors === undefined) {
    return;
  }
  const seen = new Set<XRaySector>();
  let totalBps = 0;
  for (const item of sectors) {
    if (seen.has(item.sector)) {
      throw new ValidationError(`Sector X-Ray duplicado (${item.sector}).`, {
        field: "sectorWeights",
        sector: item.sector,
      });
    }
    seen.add(item.sector);
    totalBps += item.weightBps;
  }
  if (totalBps > MAX_WEIGHT_BPS) {
    throw new ValidationError(
      "La suma de pesos por sector no puede superar el 100,00%.",
      { field: "sectorWeights", totalBps },
    );
  }
}

const EMPTY_ASSET_ALLOCATION = {
  stockBps: null,
  bondBps: null,
  cashBps: null,
  otherBps: null,
} as const;

const EMPTY_VALUATION = {
  peHundredths: null,
  pbHundredths: null,
  peCategoryHundredths: null,
  pbCategoryHundredths: null,
} as const;

function resolveManualAssetAllocation(
  existing: InstrumentXRaySnapshot | null,
  input: ParsedSaveManualXRayCompositionInput,
): {
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly assetAllocationSource: XRayBlockSource;
} {
  if (input.assetAllocation === undefined) {
    if (existing === null) {
      return {
        ...EMPTY_ASSET_ALLOCATION,
        assetAllocationSource: input.assetAllocationSource ?? "manual",
      };
    }
    return {
      stockBps: existing.stockBps,
      bondBps: existing.bondBps,
      cashBps: existing.cashBps,
      otherBps: existing.otherBps,
      assetAllocationSource:
        input.assetAllocationSource ?? existing.assetAllocationSource,
    };
  }

  const assetAllocationSource = input.assetAllocationSource ?? "manual";
  if (input.assetAllocation === null) {
    return { ...EMPTY_ASSET_ALLOCATION, assetAllocationSource };
  }

  return {
    stockBps: input.assetAllocation.stockBps,
    bondBps: input.assetAllocation.bondBps,
    cashBps: input.assetAllocation.cashBps,
    otherBps: input.assetAllocation.otherBps,
    assetAllocationSource,
  };
}

function resolveManualSectorWeights(
  existing: InstrumentXRaySnapshot | null,
  input: ParsedSaveManualXRayCompositionInput,
): {
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly sectorWeightsSource: XRayBlockSource;
} {
  if (input.sectorWeights === undefined) {
    if (existing === null) {
      return {
        sectorWeights: [],
        sectorWeightsSource: input.sectorWeightsSource ?? "manual",
      };
    }
    return {
      sectorWeights: existing.sectorWeights,
      sectorWeightsSource:
        input.sectorWeightsSource ?? existing.sectorWeightsSource,
    };
  }

  return {
    sectorWeights: input.sectorWeights,
    sectorWeightsSource: input.sectorWeightsSource ?? "manual",
  };
}

function resolveManualValuation(
  existing: InstrumentXRaySnapshot | null,
  input: ParsedSaveManualXRayCompositionInput,
): {
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
} {
  if (input.valuation === undefined) {
    if (existing === null) {
      return EMPTY_VALUATION;
    }
    return {
      peHundredths: existing.peHundredths,
      pbHundredths: existing.pbHundredths,
      peCategoryHundredths: existing.peCategoryHundredths,
      pbCategoryHundredths: existing.pbCategoryHundredths,
    };
  }

  if (input.valuation === null) {
    return EMPTY_VALUATION;
  }

  return {
    peHundredths: input.valuation.peHundredths,
    pbHundredths: input.valuation.pbHundredths,
    peCategoryHundredths: input.valuation.peCategoryHundredths,
    pbCategoryHundredths: input.valuation.pbCategoryHundredths,
  };
}

export function buildManualXRaySnapshot(params: {
  readonly userId: string;
  readonly target: CanonicalXRayTarget;
  readonly existing: InstrumentXRaySnapshot | null;
  readonly input: ParsedSaveManualXRayCompositionInput;
  readonly nowIso: string;
}): InstrumentXRaySnapshot {
  const { userId, target, existing, input, nowIso } = params;

  assertValidManualHoldings(input.topHoldings);
  assertValidAssetAllocation(input.assetAllocation);
  assertValidSectorWeights(input.sectorWeights);

  const allocation = resolveManualAssetAllocation(existing, input);
  const sectors = resolveManualSectorWeights(existing, input);
  const valuation = resolveManualValuation(existing, input);
  const fetchedAt =
    input.fetchedAt !== undefined
      ? input.fetchedAt
      : (existing?.fetchedAt ?? null);

  const coverageStatus = XRayCoverageEvaluator.evaluate({
    stockBps: allocation.stockBps,
    bondBps: allocation.bondBps,
    cashBps: allocation.cashBps,
    otherBps: allocation.otherBps,
    peHundredths: valuation.peHundredths,
    pbHundredths: valuation.pbHundredths,
    topHoldings: input.topHoldings,
    sectorWeights: sectors.sectorWeights,
  });

  return createInstrumentXRaySnapshot({
    id: existing?.id ?? crypto.randomUUID(),
    userId,
    scope: target.canonicalScope,
    vehicleId: target.vehicleId,
    analysisInstrumentId: target.analysisInstrumentId,
    watchlistInstrumentId: target.watchlistInstrumentId,
    yahooTicker: target.yahooTicker ?? existing?.yahooTicker ?? null,
    coverageStatus,
    ...allocation,
    ...valuation,
    topHoldings: input.topHoldings,
    ...sectors,
    fetchedAt,
    updatedAt: nowIso,
  });
}
