import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type {
  MarketDataProvider,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { ParsedRefreshInstrumentXRayBatchInput } from "@/shared/contracts/xray.contract";
import type { CanonicalXRayTarget } from "./xray-canonical-target.helpers";

export interface BatchContextRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentIds"
  >;
}

export type SummaryFetchOutcome =
  | { readonly ok: true; readonly summary: MarketInstrumentSummary }
  | { readonly ok: false; readonly errorMessage: string };

export interface BatchPersistenceContext {
  readonly targetsByInstrumentId: ReadonlyMap<string, CanonicalXRayTarget>;
  readonly snapshotByInstrumentId: ReadonlyMap<string, InstrumentXRaySnapshot>;
  readonly analysisMap: ReadonlyMap<string, AnalysisInstrument> | null;
  readonly watchlistMap: ReadonlyMap<string, WatchlistInstrument> | null;
}

export async function fetchUniqueBatchSummaries(
  tickers: readonly string[],
  marketDataProvider: Pick<MarketDataProvider, "fetchInstrumentSummary">,
): Promise<Map<string, SummaryFetchOutcome>> {
  const uniqueTickers = Array.from(new Set(tickers));
  const outcomes = new Map<string, SummaryFetchOutcome>();

  for (let i = 0; i < uniqueTickers.length; i += 1) {
    const ticker = uniqueTickers[i];
    if (ticker === undefined) {
      continue;
    }
    try {
      const summary = await marketDataProvider.fetchInstrumentSummary({
        symbol: ticker,
      });
      outcomes.set(ticker, { ok: true, summary });
    } catch (err) {
      const errorMessage =
        err instanceof ExternalMarketDataError
          ? err.message
          : "No se ha podido consultar este ticker en Yahoo Finance.";
      outcomes.set(ticker, { ok: false, errorMessage });

      if (
        err instanceof ExternalMarketDataError &&
        err.code === "MARKET_DATA_RATE_LIMITED"
      ) {
        for (let j = i + 1; j < uniqueTickers.length; j += 1) {
          const remainingTicker = uniqueTickers[j];
          if (remainingTicker !== undefined) {
            outcomes.set(remainingTicker, { ok: false, errorMessage });
          }
        }
        break;
      }
    }
  }

  return outcomes;
}

function buildCanonicalBatchTarget(params: {
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
  readonly analysisInst: AnalysisInstrument | undefined;
  readonly watchlistInst: WatchlistInstrument | undefined;
}): CanonicalXRayTarget {
  const { scope, instrumentId, analysisInst, watchlistInst } = params;
  if (scope === "analysis" && analysisInst !== undefined) {
    if (
      typeof analysisInst.linkedVehicleId === "string" &&
      analysisInst.linkedVehicleId.length > 0
    ) {
      return {
        requestedScope: "analysis",
        requestedTargetId: analysisInst.id,
        canonicalScope: "vehicle",
        canonicalTargetId: analysisInst.linkedVehicleId,
        vehicleId: analysisInst.linkedVehicleId,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        displayName: analysisInst.name,
        yahooTicker: analysisInst.yahooTicker,
      };
    }
    return {
      requestedScope: "analysis",
      requestedTargetId: analysisInst.id,
      canonicalScope: "analysis",
      canonicalTargetId: analysisInst.id,
      vehicleId: null,
      analysisInstrumentId: analysisInst.id,
      watchlistInstrumentId: null,
      displayName: analysisInst.name,
      yahooTicker: analysisInst.yahooTicker,
    };
  }

  return {
    requestedScope: "watchlist",
    requestedTargetId: instrumentId,
    canonicalScope: "watchlist",
    canonicalTargetId: instrumentId,
    vehicleId: null,
    analysisInstrumentId: null,
    watchlistInstrumentId: instrumentId,
    displayName: watchlistInst?.name ?? instrumentId,
    yahooTicker: watchlistInst?.yahooTicker ?? null,
  };
}

export async function loadBatchPersistenceContext(
  repos: BatchContextRepositories,
  userId: string,
  parsed: ParsedRefreshInstrumentXRayBatchInput,
): Promise<BatchPersistenceContext> {
  const analysisMap =
    parsed.scope === "analysis"
      ? new Map(
          (await repos.analysisInstruments.findAll(userId)).map((i) => [
            i.id,
            i,
          ]),
        )
      : null;
  const watchlistMap =
    parsed.scope === "watchlist"
      ? new Map(
          (await repos.watchlistInstruments.findAll(userId)).map((i) => [
            i.id,
            i,
          ]),
        )
      : null;

  const targetsByInstrumentId = new Map<string, CanonicalXRayTarget>();
  const vehicleTargetIds: string[] = [];
  const scopeTargetIds: string[] = [];

  for (const item of parsed.items) {
    const target = buildCanonicalBatchTarget({
      scope: parsed.scope,
      instrumentId: item.instrumentId,
      analysisInst: analysisMap?.get(item.instrumentId),
      watchlistInst: watchlistMap?.get(item.instrumentId),
    });
    targetsByInstrumentId.set(item.instrumentId, target);
    if (target.canonicalScope === "vehicle") {
      vehicleTargetIds.push(target.canonicalTargetId);
    } else {
      scopeTargetIds.push(target.canonicalTargetId);
    }
  }

  const [vehicleSnaps, scopeSnaps] = await Promise.all([
    vehicleTargetIds.length > 0
      ? repos.instrumentXraySnapshots.findByScopeAndInstrumentIds(
          userId,
          "vehicle",
          vehicleTargetIds,
        )
      : Promise.resolve([]),
    scopeTargetIds.length > 0
      ? repos.instrumentXraySnapshots.findByScopeAndInstrumentIds(
          userId,
          parsed.scope,
          scopeTargetIds,
        )
      : Promise.resolve([]),
  ]);

  const byCanonicalKey = new Map<string, InstrumentXRaySnapshot>();
  for (const snap of [...vehicleSnaps, ...scopeSnaps]) {
    const key =
      snap.scope === "vehicle"
        ? `vehicle:${snap.vehicleId ?? ""}`
        : snap.scope === "analysis"
          ? `analysis:${snap.analysisInstrumentId ?? ""}`
          : `watchlist:${snap.watchlistInstrumentId ?? ""}`;
    byCanonicalKey.set(key, snap);
  }

  const snapshotByInstrumentId = new Map<string, InstrumentXRaySnapshot>();
  for (const [instId, target] of targetsByInstrumentId.entries()) {
    const snap = byCanonicalKey.get(
      `${target.canonicalScope}:${target.canonicalTargetId}`,
    );
    if (snap !== undefined) {
      snapshotByInstrumentId.set(instId, snap);
    }
  }

  return {
    targetsByInstrumentId,
    snapshotByInstrumentId,
    analysisMap,
    watchlistMap,
  };
}
