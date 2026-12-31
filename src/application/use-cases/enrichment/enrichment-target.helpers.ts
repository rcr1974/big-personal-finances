import { assertNoDuplicateVehicleIdentifiers } from "@/application/use-cases/vehicles/vehicle-duplicate.helpers";
import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentXRaySnapshot,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import { updateVehicle } from "@/domain/entities/Vehicle";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { MarketInstrumentSummary } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import { XRayCompositionMerger } from "@/domain/services/enrichment/XRayCompositionMerger";
import type {
  MarketDataScope,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import type { CanonicalXRayTarget } from "./xray-canonical-target.helpers";

export interface TargetInstrumentRepos {
  readonly vehicles?:
    | (Pick<VehicleRepository, "findById" | "update"> &
        Partial<Pick<VehicleRepository, "findByIdentifiers">>)
    | undefined;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
}

export async function assertTargetInstrumentExists(params: {
  readonly scope: MarketDataScope;
  readonly userId: string;
  readonly instrumentId: string;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
}): Promise<void> {
  const { scope, userId, instrumentId } = params;
  const found =
    scope === "analysis"
      ? await params.analysisInstruments.findById(userId, instrumentId)
      : await params.watchlistInstruments.findById(userId, instrumentId);
  if (found === null) {
    throw new NotFoundError(
      scope === "analysis"
        ? "Instrumento de análisis no encontrado."
        : "Instrumento de Watchlist no encontrado.",
      { scope, instrumentId },
    );
  }
}

export async function loadAndMaybeSaveTargetTicker(params: {
  readonly repos: TargetInstrumentRepos;
  readonly scope: XRaySnapshotScope;
  readonly userId: string;
  readonly instrumentId: string;
  readonly yahooTicker: string;
  readonly saveYahooTicker: boolean;
  readonly nowIso: string;
}): Promise<{
  readonly instrumentName: string;
  readonly effectiveTicker: string | null;
}> {
  const {
    repos,
    scope,
    userId,
    instrumentId,
    yahooTicker,
    saveYahooTicker,
    nowIso,
  } = params;

  if (scope === "vehicle") {
    const vehicle =
      repos.vehicles !== undefined
        ? await repos.vehicles.findById(userId, instrumentId)
        : null;
    if (vehicle === null) {
      throw new NotFoundError("Vehículo no encontrado.", {
        scope,
        vehicleId: instrumentId,
      });
    }
    if (
      saveYahooTicker &&
      vehicle.yahooTicker !== yahooTicker &&
      repos.vehicles !== undefined
    ) {
      if (repos.vehicles.findByIdentifiers !== undefined) {
        await assertNoDuplicateVehicleIdentifiers({
          repo: { findByIdentifiers: repos.vehicles.findByIdentifiers.bind(repos.vehicles) },
          userId,
          isinOrTicker: null,
          yahooTicker,
          excludeVehicleId: vehicle.id,
          allowArchivedDuplicate: true,
          action: "update",
        });
      }
      await repos.vehicles.update(
        userId,
        updateVehicle(vehicle, { yahooTicker }, nowIso),
      );
      return { instrumentName: vehicle.name, effectiveTicker: yahooTicker };
    }
    return {
      instrumentName: vehicle.name,
      effectiveTicker: vehicle.yahooTicker,
    };
  }

  if (scope === "analysis") {
    const instrument = await repos.analysisInstruments.findById(
      userId,
      instrumentId,
    );
    if (instrument === null) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        scope,
        instrumentId,
      });
    }
    if (saveYahooTicker && instrument.yahooTicker !== yahooTicker) {
      await repos.analysisInstruments.update(
        userId,
        updateAnalysisInstrument(instrument, { yahooTicker }, nowIso),
      );
      return { instrumentName: instrument.name, effectiveTicker: yahooTicker };
    }
    return {
      instrumentName: instrument.name,
      effectiveTicker: instrument.yahooTicker,
    };
  }

  const instrument = await repos.watchlistInstruments.findById(
    userId,
    instrumentId,
  );
  if (instrument === null) {
    throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
      scope,
      instrumentId,
    });
  }
  if (saveYahooTicker && instrument.yahooTicker !== yahooTicker) {
    await repos.watchlistInstruments.update(
      userId,
      updateWatchlistInstrument(instrument, { yahooTicker }, nowIso),
    );
    return { instrumentName: instrument.name, effectiveTicker: yahooTicker };
  }
  return {
    instrumentName: instrument.name,
    effectiveTicker: instrument.yahooTicker,
  };
}

export function buildMergedXRaySnapshotFromSummary(params: {
  readonly existing: InstrumentXRaySnapshot | null;
  readonly userId: string;
  readonly target: CanonicalXRayTarget;
  readonly yahooTicker: string;
  readonly summary: MarketInstrumentSummary;
  readonly resetManual: boolean;
  readonly nowIso: string;
}): InstrumentXRaySnapshot {
  const { existing, userId, target, yahooTicker, summary, resetManual, nowIso } =
    params;

  const merged = XRayCompositionMerger.merge({
    existing,
    incomingYahoo: {
      yahooTicker,
      stockBps: summary.xray.stockBps,
      bondBps: summary.xray.bondBps,
      cashBps: summary.xray.cashBps,
      otherBps: summary.xray.otherBps,
      peHundredths: summary.xray.peHundredths,
      pbHundredths: summary.xray.pbHundredths,
      peCategoryHundredths: summary.xray.peCategoryHundredths,
      pbCategoryHundredths: summary.xray.pbCategoryHundredths,
      topHoldings: summary.xray.topHoldings,
      sectorWeights: summary.xray.sectorWeights,
    },
    resetManual,
  });

  return createInstrumentXRaySnapshot({
    id: existing?.id ?? crypto.randomUUID(),
    userId,
    scope: target.canonicalScope,
    vehicleId: target.vehicleId,
    analysisInstrumentId: target.analysisInstrumentId,
    watchlistInstrumentId: target.watchlistInstrumentId,
    yahooTicker: merged.yahooTicker,
    coverageStatus: merged.coverageStatus,
    stockBps: merged.stockBps,
    bondBps: merged.bondBps,
    cashBps: merged.cashBps,
    otherBps: merged.otherBps,
    assetAllocationSource: merged.assetAllocationSource,
    peHundredths: merged.peHundredths,
    pbHundredths: merged.pbHundredths,
    peCategoryHundredths: merged.peCategoryHundredths,
    pbCategoryHundredths: merged.pbCategoryHundredths,
    topHoldings: merged.topHoldings,
    sectorWeights: merged.sectorWeights,
    sectorWeightsSource: merged.sectorWeightsSource,
    fetchedAt: nowIso,
    updatedAt: nowIso,
  });
}
