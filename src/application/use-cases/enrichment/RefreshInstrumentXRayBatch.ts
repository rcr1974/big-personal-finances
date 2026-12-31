import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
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
import { buildMergedXRaySnapshotFromSummary } from "./enrichment-target.helpers";
import {
  fetchUniqueBatchSummaries,
  loadBatchPersistenceContext,
  type BatchPersistenceContext,
  type SummaryFetchOutcome,
} from "./xray-batch.helpers";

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

async function persistSingleBatchItem(params: {
  readonly repos: RefreshInstrumentXRayBatchRepositories;
  readonly context: BatchPersistenceContext;
  readonly userId: string;
  readonly saveYahooTickers: boolean;
  readonly item: ParsedRefreshInstrumentXRayBatchInput["items"][number];
  readonly outcome: SummaryFetchOutcome | undefined;
  readonly nowIso: string;
}): Promise<BatchResultItem> {
  const { repos, context, userId, saveYahooTickers, item, outcome, nowIso } =
    params;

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

  const target = context.targetsByInstrumentId.get(item.instrumentId);
  if (target === undefined) {
    throw new NotFoundError("Instrumento no encontrado en el lote X-Ray.", {
      instrumentId: item.instrumentId,
    });
  }

  const snapshot = buildMergedXRaySnapshotFromSummary({
    existing: context.snapshotByInstrumentId.get(item.instrumentId) ?? null,
    userId,
    target,
    yahooTicker: item.yahooTicker,
    summary: outcome.summary,
    resetManual: false,
    nowIso,
  });
  await repos.instrumentXraySnapshots.upsert(userId, snapshot);

  if (saveYahooTickers) {
    const analysisInst = context.analysisMap?.get(item.instrumentId);
    if (
      analysisInst !== undefined &&
      analysisInst.yahooTicker !== item.yahooTicker
    ) {
      await repos.analysisInstruments.update(
        userId,
        updateAnalysisInstrument(
          analysisInst,
          { yahooTicker: item.yahooTicker },
          nowIso,
        ),
      );
    }
    const watchlistInst = context.watchlistMap?.get(item.instrumentId);
    if (
      watchlistInst !== undefined &&
      watchlistInst.yahooTicker !== item.yahooTicker
    ) {
      await repos.watchlistInstruments.update(
        userId,
        updateWatchlistInstrument(
          watchlistInst,
          { yahooTicker: item.yahooTicker },
          nowIso,
        ),
      );
    }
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

    const outcomesByTicker = await fetchUniqueBatchSummaries(
      parsed.items.map((item) => item.yahooTicker),
      this.deps.marketDataProvider,
    );
    const nowIso = this.deps.clock.nowIso();

    return this.deps.unitOfWork.run(async (repos) => {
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

      return parseOutputDto(RefreshInstrumentXRayBatchResponseSchema, {
        scope: parsed.scope,
        refreshedCount,
        unavailableCount,
        errorCount,
        results,
      });
    });
  }
}
