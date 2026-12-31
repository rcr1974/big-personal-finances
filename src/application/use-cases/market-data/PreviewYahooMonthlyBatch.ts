import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import {
  assertBatchInstrumentsExist,
  buildErrorBatchRow,
  buildResolvedBatchRow,
  fetchUniqueTickersSequentially,
  partitionUniqueBatchTargets,
  type BatchRowContext,
} from "@/application/use-cases/market-data/yahoo-batch-helpers";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import {
  MarketHistoryAggregator,
  type ExistingMonthlyRecord,
} from "@/domain/services/MarketHistoryAggregator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import {
  PreviewYahooMonthlyBatchInputSchema,
  PreviewYahooMonthlyBatchResponseSchema,
  type PreviewYahooMonthlyBatchInput,
  type PreviewYahooMonthlyBatchResponseDto,
  type YahooMonthlyBatchPreviewRowDto,
} from "@/shared/contracts/market-data.contract";

export interface PreviewYahooMonthlyBatchDeps {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findByIds">;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrumentAndYearMonth"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findByIds"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrumentAndYearMonth"
  >;
  readonly marketDataProvider: MarketDataProvider;
  readonly clock: Clock;
}

function resolveBatchInstrumentMetadata(
  scope: MarketDataScope,
  instrumentId: string,
  analysisById: ReadonlyMap<string, AnalysisInstrument>,
  watchlistById: ReadonlyMap<string, WatchlistInstrument>,
): {
  readonly instrumentName: string;
  readonly instrumentIsin: string | null;
  readonly storedYahooTicker: string | null;
} {
  if (scope === "analysis") {
    const inst = analysisById.get(instrumentId);
    if (inst === undefined) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }
    return {
      instrumentName: inst.name,
      instrumentIsin: inst.isinOrTicker,
      storedYahooTicker: inst.yahooTicker,
    };
  }

  const inst = watchlistById.get(instrumentId);
  if (inst === undefined) {
    throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
      instrumentId,
    });
  }
  return {
    instrumentName: inst.name,
    instrumentIsin: inst.isin,
    storedYahooTicker: inst.yahooTicker,
  };
}

export class PreviewYahooMonthlyBatchUseCase {
  private readonly deps: PreviewYahooMonthlyBatchDeps;

  constructor(deps: PreviewYahooMonthlyBatchDeps) {
    this.deps = deps;
  }

  private async loadExistingMonthlyPair(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
    yearMonth: string,
    prevYearMonth: string,
  ): Promise<
    readonly [ExistingMonthlyRecord | null, ExistingMonthlyRecord | null]
  > {
    const repo =
      scope === "analysis"
        ? this.deps.instrumentMonthlyReturns
        : this.deps.watchlistMonthlyReturns;
    const [current, prev] = await Promise.all([
      repo.findByInstrumentAndYearMonth(userId, instrumentId, yearMonth),
      repo.findByInstrumentAndYearMonth(userId, instrumentId, prevYearMonth),
    ]);
    return [
      current === null
        ? null
        : {
            closePrice: current.closePrice,
            returnBps: current.returnBps,
            source: current.source,
          },
      prev === null
        ? null
        : {
            closePrice: prev.closePrice,
            returnBps: prev.returnBps,
            source: prev.source,
          },
    ];
  }

  async execute(
    userId: string,
    input: PreviewYahooMonthlyBatchInput,
  ): Promise<PreviewYahooMonthlyBatchResponseDto> {
    const parsed = PreviewYahooMonthlyBatchInputSchema.parse(input);
    const { analysisIds, watchlistIds } = partitionUniqueBatchTargets(
      parsed.items,
      "Hay instrumentos duplicados en la consulta en lote.",
    );

    const window = MarketHistoryAggregator.resolveSingleMonthWindow(
      parsed.yearMonth,
      this.deps.clock,
    );
    const targetYm = YearMonth.parse(parsed.yearMonth);
    const prevYearMonth = targetYm.previous().toString();
    const isPartialPeriod = targetYm.equals(this.deps.clock.currentYearMonth());

    const [foundAnalysis, foundWatchlist] = await Promise.all([
      analysisIds.length > 0
        ? this.deps.analysisInstruments.findByIds(userId, analysisIds)
        : Promise.resolve([]),
      watchlistIds.length > 0
        ? this.deps.watchlistInstruments.findByIds(userId, watchlistIds)
        : Promise.resolve([]),
    ]);

    const analysisById = new Map(foundAnalysis.map((inst) => [inst.id, inst]));
    const watchlistById = new Map(
      foundWatchlist.map((inst) => [inst.id, inst]),
    );
    assertBatchInstrumentsExist(parsed.items, analysisById, watchlistById);

    const outcomesByTicker = await fetchUniqueTickersSequentially(
      parsed.items.map((item) => item.yahooTicker),
      window,
      this.deps.marketDataProvider,
    );

    const rows: YahooMonthlyBatchPreviewRowDto[] = [];
    let nonEurCount = 0;
    let newCount = 0;
    let conflictCount = 0;
    let errorCount = 0;

    for (const item of parsed.items) {
      const meta = resolveBatchInstrumentMetadata(
        item.scope,
        item.instrumentId,
        analysisById,
        watchlistById,
      );
      const [existingCurrent, existingPrev] =
        await this.loadExistingMonthlyPair(
          userId,
          item.scope,
          item.instrumentId,
          parsed.yearMonth,
          prevYearMonth,
        );

      const context: BatchRowContext = {
        scope: item.scope,
        instrumentId: item.instrumentId,
        instrumentName: meta.instrumentName,
        instrumentIsin: meta.instrumentIsin,
        yahooTicker: item.yahooTicker,
        tickerChanged: meta.storedYahooTicker !== item.yahooTicker,
        yearMonth: parsed.yearMonth,
        isPartialPeriod,
      };

      const outcome = outcomesByTicker.get(item.yahooTicker);
      if (outcome === undefined || !outcome.ok) {
        errorCount += 1;
        rows.push(
          buildErrorBatchRow(
            context,
            existingCurrent,
            outcome?.errorMessage ??
              "No se ha podido consultar este ticker en Yahoo Finance.",
          ),
        );
        continue;
      }

      const existingMonthlyByPeriod = new Map<string, ExistingMonthlyRecord>();
      if (existingCurrent !== null) {
        existingMonthlyByPeriod.set(parsed.yearMonth, existingCurrent);
      }
      if (existingPrev !== null) {
        existingMonthlyByPeriod.set(prevYearMonth, existingPrev);
      }

      const single = MarketHistoryAggregator.buildSingleMonthPreview({
        series: outcome.series,
        yearMonth: parsed.yearMonth,
        clock: this.deps.clock,
        existingMonthlyByPeriod,
      });

      if (single.meta.isNonEurCurrency) {
        nonEurCount += 1;
      }
      if (single.row.status === "new") {
        newCount += 1;
      } else if (single.row.status === "conflict") {
        conflictCount += 1;
      }

      rows.push(buildResolvedBatchRow(context, single));
    }

    return parseOutputDto(PreviewYahooMonthlyBatchResponseSchema, {
      yearMonth: parsed.yearMonth,
      isPartialPeriod,
      nonEurCount,
      newCount,
      conflictCount,
      errorCount,
      rows,
    });
  }
}
