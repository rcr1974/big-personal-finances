import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { MarketInstrumentSummary } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import { XRayCoverageEvaluator } from "@/domain/services/enrichment/XRayCoverageEvaluator";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";

export interface TargetInstrumentRepos {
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
  readonly scope: MarketDataScope;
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

export function buildXRaySnapshotFromSummary(params: {
  readonly id: string;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
  readonly yahooTicker: string;
  readonly summary: MarketInstrumentSummary;
  readonly nowIso: string;
}) {
  const { id, userId, scope, instrumentId, yahooTicker, summary, nowIso } =
    params;
  const coverageStatus = XRayCoverageEvaluator.evaluate(summary.xray);
  return createInstrumentXRaySnapshot({
    id,
    userId,
    scope,
    vehicleId: null,
    analysisInstrumentId: scope === "analysis" ? instrumentId : null,
    watchlistInstrumentId: scope === "watchlist" ? instrumentId : null,
    yahooTicker,
    coverageStatus,
    stockBps: summary.xray.stockBps,
    bondBps: summary.xray.bondBps,
    cashBps: summary.xray.cashBps,
    otherBps: summary.xray.otherBps,
    assetAllocationSource: "yahoo",
    peHundredths: summary.xray.peHundredths,
    pbHundredths: summary.xray.pbHundredths,
    peCategoryHundredths: summary.xray.peCategoryHundredths,
    pbCategoryHundredths: summary.xray.pbCategoryHundredths,
    topHoldings: summary.xray.topHoldings,
    sectorWeights: summary.xray.sectorWeights,
    sectorWeightsSource: "yahoo",
    fetchedAt: nowIso,
    updatedAt: nowIso,
  });
}
