import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDataProvider,
  MarketFullHistoryOutput,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import type { MarketFundSheetRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MarketFundSheetBuilder } from "@/domain/services/market-sheet/MarketFundSheetBuilder";
import {
  SyncMarketFundSheetInputSchema,
  SyncMarketFundSheetResponseSchema,
  type SyncMarketFundSheetInput,
  type SyncMarketFundSheetResponseDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import { propagateIdempotentFromCache } from "./market-fund-sheet-cache-hydration.helpers";
import {
  sanitizeSyncErrorMessage,
  toMarketFundSheetDto,
} from "./market-fund-sheet-dto.mapper";
import {
  propagateFullSync,
  type SyncMarketFundSheetRepositories,
} from "./market-fund-sheet-propagation.helpers";

export type { SyncMarketFundSheetRepositories };

const HISTORY_LOOKBACK_YEARS = 25;

export interface SyncMarketFundSheetDeps {
  readonly unitOfWork: UnitOfWork<SyncMarketFundSheetRepositories>;
  readonly marketFundSheets: Pick<
    MarketFundSheetRepository,
    "findByTicker" | "upsert"
  >;
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchInstrumentSummary" | "fetchFullMarketHistory"
  >;
  readonly clock: Clock;
}

interface ParallelFetchOutcome {
  readonly summary: MarketInstrumentSummary | null;
  readonly history: MarketFullHistoryOutput | null;
  readonly warnings: string[];
  readonly fatalError: ExternalMarketDataError | null;
}

function isRateLimitedError(reason: unknown): reason is ExternalMarketDataError {
  return (
    reason instanceof ExternalMarketDataError &&
    reason.code === "MARKET_DATA_RATE_LIMITED"
  );
}

function toExternalMarketError(
  reason: unknown,
  yahooTicker: string,
): ExternalMarketDataError {
  if (reason instanceof ExternalMarketDataError) {
    return reason;
  }
  return new ExternalMarketDataError(
    "MARKET_DATA_UNAVAILABLE",
    "No se ha podido consultar Yahoo Finance en este momento.",
    502,
    { symbol: yahooTicker },
  );
}

function evaluateParallelFetchOutcome(
  yahooTicker: string,
  summaryResult: PromiseSettledResult<MarketInstrumentSummary>,
  historyResult: PromiseSettledResult<MarketFullHistoryOutput>,
): ParallelFetchOutcome {
  if (
    summaryResult.status === "rejected" &&
    isRateLimitedError(summaryResult.reason)
  ) {
    return {
      summary: null,
      history: null,
      warnings: [],
      fatalError: summaryResult.reason,
    };
  }
  if (
    historyResult.status === "rejected" &&
    isRateLimitedError(historyResult.reason)
  ) {
    return {
      summary: null,
      history: null,
      warnings: [],
      fatalError: historyResult.reason,
    };
  }

  if (
    summaryResult.status === "rejected" &&
    historyResult.status === "rejected"
  ) {
    const primaryReason =
      summaryResult.reason instanceof ExternalMarketDataError
        ? summaryResult.reason
        : historyResult.reason;
    return {
      summary: null,
      history: null,
      warnings: [],
      fatalError: toExternalMarketError(primaryReason, yahooTicker),
    };
  }

  const warnings: string[] = [];
  const summary =
    summaryResult.status === "fulfilled" ? summaryResult.value : null;
  const history =
    historyResult.status === "fulfilled" ? historyResult.value : null;

  if (summary === null) {
    warnings.push(
      "No se pudo obtener el resumen fundamental ni X-Ray desde Yahoo Finance; se ha sincronizado la serie histórica disponible.",
    );
  }
  if (history === null) {
    warnings.push(
      "No se pudo descargar la serie histórica ni dividendos desde Yahoo Finance; se ha sincronizado el perfil fundamental disponible.",
    );
  }

  return { summary, history, warnings, fatalError: null };
}

export class SyncMarketFundSheetUseCase {
  private readonly deps: SyncMarketFundSheetDeps;

  constructor(deps: SyncMarketFundSheetDeps) {
    this.deps = deps;
  }

  private async persistErrorStatus(params: {
    readonly userId: string;
    readonly yahooTicker: string;
    readonly existingSheet: MarketFundSheet | null;
    readonly sheetId: string;
    readonly error: unknown;
  }): Promise<void> {
    const errorSheet = MarketFundSheetBuilder.buildErrorSheet({
      existing: params.existingSheet,
      id: params.sheetId,
      userId: params.userId,
      yahooTicker: params.yahooTicker,
      syncError: sanitizeSyncErrorMessage(params.error),
      nowIso: this.deps.clock.nowIso(),
    });
    await this.deps.marketFundSheets.upsert(params.userId, errorSheet);
  }

  private async executeFromCache(
    userId: string,
    yahooTicker: string,
    existingSheet: MarketFundSheet,
  ): Promise<SyncMarketFundSheetResponseDto> {
    const nowIso = this.deps.clock.nowIso();
    return this.deps.unitOfWork.run(async (repos) => {
      const monthlyQuotes = await repos.marketFundMonthlyQuotes.findByTicker(
        userId,
        yahooTicker,
      );
      const propagated = await propagateIdempotentFromCache({
        repos,
        userId,
        yahooTicker,
        sheet: existingSheet,
        monthlyQuotes,
        nowIso,
      });
      return parseOutputDto(SyncMarketFundSheetResponseSchema, {
        reusedCache: true,
        warnings: [],
        sheet: toMarketFundSheetDto(existingSheet),
        monthlyQuotesCount: monthlyQuotes.length,
        propagated,
      });
    });
  }

  private async fetchFromYahooParallel(
    yahooTicker: string,
  ): Promise<ParallelFetchOutcome> {
    const currentYear = this.deps.clock.currentYearMonth().year;
    const fromDate = `${String(currentYear - HISTORY_LOOKBACK_YEARS)}-01-01`;
    const toDate = this.deps.clock.todayIso();

    const [summaryResult, historyResult] = await Promise.allSettled([
      this.deps.marketDataProvider.fetchInstrumentSummary({
        symbol: yahooTicker,
      }),
      this.deps.marketDataProvider.fetchFullMarketHistory({
        symbol: yahooTicker,
        fromDate,
        toDate,
        priceMode: "adjusted",
      }),
    ]);

    return evaluateParallelFetchOutcome(
      yahooTicker,
      summaryResult,
      historyResult,
    );
  }

  private async persistAtomicSync(params: {
    readonly userId: string;
    readonly yahooTicker: string;
    readonly sheetId: string;
    readonly existingSheet: MarketFundSheet | null;
    readonly outcome: ParallelFetchOutcome;
  }): Promise<SyncMarketFundSheetResponseDto> {
    const { userId, yahooTicker, sheetId, existingSheet, outcome } = params;
    const nowIso = this.deps.clock.nowIso();

    const monthlyQuotes =
      outcome.history !== null
        ? MarketFundSheetBuilder.buildMonthlyQuotes({
            userId,
            yahooTicker,
            series: {
              meta: outcome.history.meta,
              quotes: outcome.history.quotes,
            },
            clock: this.deps.clock,
            nowIso,
          })
        : [];

    if (outcome.history !== null && monthlyQuotes.length === 0) {
      outcome.warnings.push(
        "Yahoo Finance no devolvió cotizaciones diarias válidas para este ticker.",
      );
    }

    const readySheet = MarketFundSheetBuilder.buildSheet({
      id: sheetId,
      userId,
      yahooTicker,
      existing: existingSheet,
      summary: outcome.summary,
      history: outcome.history,
      monthlyQuotes,
      nowIso,
    });

    return this.deps.unitOfWork.run(async (repos) => {
      await repos.marketFundSheets.upsert(userId, readySheet);

      let monthlyQuotesCount = monthlyQuotes.length;
      if (outcome.history !== null) {
        await repos.marketFundMonthlyQuotes.deleteByTicker(userId, yahooTicker);
        if (monthlyQuotes.length > 0) {
          await repos.marketFundMonthlyQuotes.insertMany(userId, monthlyQuotes);
        }
      } else {
        monthlyQuotesCount = await repos.marketFundMonthlyQuotes.countByTicker(
          userId,
          yahooTicker,
        );
      }

      const propagated = await propagateFullSync({
        repos,
        userId,
        yahooTicker,
        sheet: readySheet,
        summary: outcome.summary,
        history: outcome.history,
        monthlyQuotes,
        nowIso,
      });

      return parseOutputDto(SyncMarketFundSheetResponseSchema, {
        reusedCache: false,
        warnings: outcome.warnings,
        sheet: toMarketFundSheetDto(readySheet),
        monthlyQuotesCount,
        propagated,
      });
    });
  }

  async execute(
    userId: string,
    input: SyncMarketFundSheetInput,
  ): Promise<SyncMarketFundSheetResponseDto> {
    const { yahooTicker, forceRefresh } =
      SyncMarketFundSheetInputSchema.parse(input);
    const existingSheet = await this.deps.marketFundSheets.findByTicker(
      userId,
      yahooTicker,
    );

    if (
      !forceRefresh &&
      existingSheet !== null &&
      existingSheet.syncStatus === "ready" &&
      existingSheet.fetchedAt !== null
    ) {
      return this.executeFromCache(userId, yahooTicker, existingSheet);
    }

    const sheetId = existingSheet?.id ?? crypto.randomUUID();
    const syncingSheet = MarketFundSheetBuilder.buildSyncingSheet({
      existing: existingSheet,
      id: sheetId,
      userId,
      yahooTicker,
      nowIso: this.deps.clock.nowIso(),
    });
    await this.deps.marketFundSheets.upsert(userId, syncingSheet);

    try {
      const outcome = await this.fetchFromYahooParallel(yahooTicker);
      if (outcome.fatalError !== null) {
        throw outcome.fatalError;
      }

      return await this.persistAtomicSync({
        userId,
        yahooTicker,
        sheetId,
        existingSheet,
        outcome,
      });
    } catch (error) {
      await this.persistErrorStatus({
        userId,
        yahooTicker,
        existingSheet,
        sheetId,
        error,
      });
      throw error;
    }
  }
}
