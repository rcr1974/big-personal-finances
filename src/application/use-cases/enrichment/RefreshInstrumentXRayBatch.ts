import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import {
  ExternalMarketDataError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDataProvider,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import {
  RefreshInstrumentXRayBatchInputSchema,
  RefreshInstrumentXRayBatchResponseSchema,
  type ParsedRefreshInstrumentXRayBatchInput,
  type RefreshInstrumentXRayBatchInput,
  type RefreshInstrumentXRayBatchResponseDto,
} from "@/shared/contracts/xray.contract";
import { buildXRaySnapshotFromSummary } from "./enrichment-target.helpers";

export interface RefreshInstrumentXRayBatchRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findAll" | "update"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findAll" | "update"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentIds" | "upsert"
  >;
}

export interface RefreshInstrumentXRayBatchDeps {
  readonly unitOfWork: UnitOfWork<RefreshInstrumentXRayBatchRepositories>;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchInstrumentSummary"
  >;
  readonly clock: Clock;
}

type SummaryFetchOutcome =
  | { readonly ok: true; readonly summary: MarketInstrumentSummary }
  | { readonly ok: false; readonly errorMessage: string };

type BatchResultItem = RefreshInstrumentXRayBatchResponseDto["results"][number];

function assertNoDuplicateInstrumentIds(
  items: ParsedRefreshInstrumentXRayBatchInput["items"],
): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.instrumentId)) {
      throw new ValidationError(
        "Hay instrumentos duplicados en el lote de actualización X-Ray.",
        { instrumentId: item.instrumentId },
      );
    }
    seen.add(item.instrumentId);
  }
}

async function fetchUniqueSummaries(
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

async function maybeUpdateBatchTicker(params: {
  readonly repos: RefreshInstrumentXRayBatchRepositories;
  readonly userId: string;
  readonly instrumentId: string;
  readonly yahooTicker: string;
  readonly nowIso: string;
  readonly analysisMap: ReadonlyMap<string, AnalysisInstrument> | null;
  readonly watchlistMap: ReadonlyMap<string, WatchlistInstrument> | null;
}): Promise<void> {
  const {
    repos,
    userId,
    instrumentId,
    yahooTicker,
    nowIso,
    analysisMap,
    watchlistMap,
  } = params;

  if (analysisMap !== null) {
    const inst = analysisMap.get(instrumentId);
    if (inst !== undefined && inst.yahooTicker !== yahooTicker) {
      await repos.analysisInstruments.update(
        userId,
        updateAnalysisInstrument(inst, { yahooTicker }, nowIso),
      );
    }
    return;
  }

  if (watchlistMap !== null) {
    const inst = watchlistMap.get(instrumentId);
    if (inst !== undefined && inst.yahooTicker !== yahooTicker) {
      await repos.watchlistInstruments.update(
        userId,
        updateWatchlistInstrument(inst, { yahooTicker }, nowIso),
      );
    }
  }
}

interface BatchPersistenceContext {
  readonly snapshotByInstrumentId: ReadonlyMap<string, InstrumentXRaySnapshot>;
  readonly analysisMap: ReadonlyMap<string, AnalysisInstrument> | null;
  readonly watchlistMap: ReadonlyMap<string, WatchlistInstrument> | null;
}

async function loadBatchPersistenceContext(
  repos: RefreshInstrumentXRayBatchRepositories,
  userId: string,
  parsed: ParsedRefreshInstrumentXRayBatchInput,
): Promise<BatchPersistenceContext> {
  const instrumentIds = parsed.items.map((item) => item.instrumentId);
  const existingSnapshots =
    await repos.instrumentXraySnapshots.findByScopeAndInstrumentIds(
      userId,
      parsed.scope,
      instrumentIds,
    );

  const snapshotByInstrumentId = new Map<string, InstrumentXRaySnapshot>();
  for (const snap of existingSnapshots) {
    const key =
      snap.scope === "analysis"
        ? snap.analysisInstrumentId
        : snap.watchlistInstrumentId;
    if (key !== null) {
      snapshotByInstrumentId.set(key, snap);
    }
  }

  const analysisMap =
    parsed.saveYahooTickers && parsed.scope === "analysis"
      ? new Map(
          (await repos.analysisInstruments.findAll(userId)).map((i) => [
            i.id,
            i,
          ]),
        )
      : null;
  const watchlistMap =
    parsed.saveYahooTickers && parsed.scope === "watchlist"
      ? new Map(
          (await repos.watchlistInstruments.findAll(userId)).map((i) => [
            i.id,
            i,
          ]),
        )
      : null;

  return { snapshotByInstrumentId, analysisMap, watchlistMap };
}

async function persistSingleBatchItem(params: {
  readonly repos: RefreshInstrumentXRayBatchRepositories;
  readonly context: BatchPersistenceContext;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly saveYahooTickers: boolean;
  readonly item: ParsedRefreshInstrumentXRayBatchInput["items"][number];
  readonly outcome: SummaryFetchOutcome | undefined;
  readonly nowIso: string;
}): Promise<BatchResultItem> {
  const {
    repos,
    context,
    userId,
    scope,
    saveYahooTickers,
    item,
    outcome,
    nowIso,
  } = params;

  if (outcome === undefined || !outcome.ok) {
    return {
      instrumentId: item.instrumentId,
      yahooTicker: item.yahooTicker,
      status: "error",
      coverageStatus: null,
      errorMessage:
        outcome?.errorMessage ??
        "No se ha podido consultar este ticker en Yahoo Finance.",
    };
  }

  const existingSnap = context.snapshotByInstrumentId.get(item.instrumentId);
  const snapshot = buildXRaySnapshotFromSummary({
    id: existingSnap?.id ?? crypto.randomUUID(),
    userId,
    scope,
    instrumentId: item.instrumentId,
    yahooTicker: item.yahooTicker,
    summary: outcome.summary,
    nowIso,
  });
  await repos.instrumentXraySnapshots.upsert(userId, snapshot);

  if (saveYahooTickers) {
    await maybeUpdateBatchTicker({
      repos,
      userId,
      instrumentId: item.instrumentId,
      yahooTicker: item.yahooTicker,
      nowIso,
      analysisMap: context.analysisMap,
      watchlistMap: context.watchlistMap,
    });
  }

  return {
    instrumentId: item.instrumentId,
    yahooTicker: item.yahooTicker,
    status:
      snapshot.coverageStatus === "unavailable" ? "unavailable" : "refreshed",
    coverageStatus: snapshot.coverageStatus,
    errorMessage: null,
  };
}

async function persistBatchResults(params: {
  readonly repos: RefreshInstrumentXRayBatchRepositories;
  readonly userId: string;
  readonly parsed: ParsedRefreshInstrumentXRayBatchInput;
  readonly outcomesByTicker: ReadonlyMap<string, SummaryFetchOutcome>;
  readonly nowIso: string;
}): Promise<RefreshInstrumentXRayBatchResponseDto> {
  const { repos, userId, parsed, outcomesByTicker, nowIso } = params;
  const context = await loadBatchPersistenceContext(repos, userId, parsed);

  let refreshedCount = 0;
  let unavailableCount = 0;
  let errorCount = 0;
  const results: BatchResultItem[] = [];

  for (const item of parsed.items) {
    const result = await persistSingleBatchItem({
      repos,
      context,
      userId,
      scope: parsed.scope,
      saveYahooTickers: parsed.saveYahooTickers,
      item,
      outcome: outcomesByTicker.get(item.yahooTicker),
      nowIso,
    });
    results.push(result);
    if (result.status === "refreshed") {
      refreshedCount += 1;
    } else if (result.status === "unavailable") {
      unavailableCount += 1;
    } else {
      errorCount += 1;
    }
  }

  return RefreshInstrumentXRayBatchResponseSchema.parse({
    scope: parsed.scope,
    refreshedCount,
    unavailableCount,
    errorCount,
    results,
  });
}

async function assertAllTargetsExist(params: {
  readonly scope: MarketDataScope;
  readonly userId: string;
  readonly items: ParsedRefreshInstrumentXRayBatchInput["items"];
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
}): Promise<void> {
  const existing =
    params.scope === "analysis"
      ? await params.analysisInstruments.findAll(params.userId)
      : await params.watchlistInstruments.findAll(params.userId);
  const existingIds = new Set(existing.map((item) => item.id));

  for (const item of params.items) {
    if (!existingIds.has(item.instrumentId)) {
      throw new NotFoundError(
        params.scope === "analysis"
          ? "Instrumento de análisis no encontrado."
          : "Instrumento de Watchlist no encontrado.",
        { scope: params.scope, instrumentId: item.instrumentId },
      );
    }
  }
}

export class RefreshInstrumentXRayBatchUseCase {
  private readonly deps: RefreshInstrumentXRayBatchDeps;

  constructor(deps: RefreshInstrumentXRayBatchDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: RefreshInstrumentXRayBatchInput,
  ): Promise<RefreshInstrumentXRayBatchResponseDto> {
    const parsed = RefreshInstrumentXRayBatchInputSchema.parse(input);
    assertNoDuplicateInstrumentIds(parsed.items);

    await assertAllTargetsExist({
      scope: parsed.scope,
      userId,
      items: parsed.items,
      analysisInstruments: this.deps.analysisInstruments,
      watchlistInstruments: this.deps.watchlistInstruments,
    });

    const outcomesByTicker = await fetchUniqueSummaries(
      parsed.items.map((item) => item.yahooTicker),
      this.deps.marketDataProvider,
    );
    const nowIso = this.deps.clock.nowIso();

    return this.deps.unitOfWork.run((repos) =>
      persistBatchResults({
        repos,
        userId,
        parsed,
        outcomesByTicker,
        nowIso,
      }),
    );
  }
}
