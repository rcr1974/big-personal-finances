import {
  ExternalMarketDataError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDailySeries,
  MarketDataProvider,
} from "@/domain/ports/MarketDataProvider";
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
import {
  PreviewYahooMonthlyBatchInputSchema,
  PreviewYahooMonthlyBatchResponseSchema,
  type PreviewYahooMonthlyBatchInput,
  type PreviewYahooMonthlyBatchResponseDto,
  type YahooMonthlyBatchPreviewRowDto,
} from "@/shared/contracts/market-data.contract";

type TickerFetchOutcome =
  | { readonly ok: true; readonly series: MarketDailySeries }
  | { readonly ok: false; readonly errorMessage: string };

export class PreviewYahooMonthlyBatchUseCase {
  private readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findByIds"
  >;
  private readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrumentAndYearMonth"
  >;
  private readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findByIds"
  >;
  private readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrumentAndYearMonth"
  >;
  private readonly marketDataProvider: MarketDataProvider;
  private readonly clock: Clock;

  constructor(
    analysisInstruments: Pick<AnalysisInstrumentRepository, "findByIds">,
    instrumentMonthlyReturns: Pick<
      InstrumentMonthlyReturnRepository,
      "findByInstrumentAndYearMonth"
    >,
    watchlistInstruments: Pick<WatchlistInstrumentRepository, "findByIds">,
    watchlistMonthlyReturns: Pick<
      WatchlistMonthlyReturnRepository,
      "findByInstrumentAndYearMonth"
    >,
    marketDataProvider: MarketDataProvider,
    clock: Clock,
  ) {
    this.analysisInstruments = analysisInstruments;
    this.instrumentMonthlyReturns = instrumentMonthlyReturns;
    this.watchlistInstruments = watchlistInstruments;
    this.watchlistMonthlyReturns = watchlistMonthlyReturns;
    this.marketDataProvider = marketDataProvider;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: PreviewYahooMonthlyBatchInput,
  ): Promise<PreviewYahooMonthlyBatchResponseDto> {
    const parsed = PreviewYahooMonthlyBatchInputSchema.parse(input);

    const seenTargets = new Set<string>();
    const analysisIds: string[] = [];
    const watchlistIds: string[] = [];

    for (const item of parsed.items) {
      const targetKey = `${item.scope}::${item.instrumentId}`;
      if (seenTargets.has(targetKey)) {
        throw new ValidationError(
          "Hay instrumentos duplicados en la consulta en lote.",
          { scope: item.scope, instrumentId: item.instrumentId },
        );
      }
      seenTargets.add(targetKey);

      if (item.scope === "analysis") {
        analysisIds.push(item.instrumentId);
      } else {
        watchlistIds.push(item.instrumentId);
      }
    }

    const window = MarketHistoryAggregator.resolveSingleMonthWindow(
      parsed.yearMonth,
      this.clock,
    );
    const targetYm = YearMonth.parse(parsed.yearMonth);
    const prevYearMonth = targetYm.previous().toString();
    const isPartialPeriod = targetYm.equals(this.clock.currentYearMonth());

    const [foundAnalysis, foundWatchlist] = await Promise.all([
      analysisIds.length > 0
        ? this.analysisInstruments.findByIds(userId, analysisIds)
        : Promise.resolve([]),
      watchlistIds.length > 0
        ? this.watchlistInstruments.findByIds(userId, watchlistIds)
        : Promise.resolve([]),
    ]);

    const analysisById = new Map(foundAnalysis.map((inst) => [inst.id, inst]));
    const watchlistById = new Map(
      foundWatchlist.map((inst) => [inst.id, inst]),
    );

    for (const item of parsed.items) {
      const exists =
        item.scope === "analysis"
          ? analysisById.has(item.instrumentId)
          : watchlistById.has(item.instrumentId);
      if (!exists) {
        throw new NotFoundError(
          item.scope === "analysis"
            ? "Instrumento de análisis no encontrado."
            : "Instrumento de Watchlist no encontrado.",
          { scope: item.scope, instrumentId: item.instrumentId },
        );
      }
    }

    // Deduplicación estricta por ticker y consulta secuencial aislando errores
    const uniqueTickers = Array.from(
      new Set(parsed.items.map((item) => item.yahooTicker)),
    );
    const outcomesByTicker = new Map<string, TickerFetchOutcome>();

    for (const ticker of uniqueTickers) {
      try {
        const series = await this.marketDataProvider.fetchDailySeries({
          symbol: ticker,
          fromDate: window.fromDate,
          toDate: window.toDate,
        });
        outcomesByTicker.set(ticker, { ok: true, series });
      } catch (err) {
        if (err instanceof ExternalMarketDataError) {
          outcomesByTicker.set(ticker, {
            ok: false,
            errorMessage: err.message,
          });
        } else {
          outcomesByTicker.set(ticker, {
            ok: false,
            errorMessage:
              "No se ha podido consultar este ticker en Yahoo Finance.",
          });
        }
      }
    }

    const rows: YahooMonthlyBatchPreviewRowDto[] = [];
    let nonEurCount = 0;
    let newCount = 0;
    let conflictCount = 0;
    let errorCount = 0;

    for (const item of parsed.items) {
      let instrumentName: string;
      let instrumentIsin: string | null;
      let storedYahooTicker: string | null;

      if (item.scope === "analysis") {
        const inst = analysisById.get(item.instrumentId);
        if (inst === undefined) {
          throw new NotFoundError("Instrumento de análisis no encontrado.", {
            instrumentId: item.instrumentId,
          });
        }
        instrumentName = inst.name;
        instrumentIsin = inst.isinOrTicker;
        storedYahooTicker = inst.yahooTicker;
      } else {
        const inst = watchlistById.get(item.instrumentId);
        if (inst === undefined) {
          throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
            instrumentId: item.instrumentId,
          });
        }
        instrumentName = inst.name;
        instrumentIsin = inst.isin;
        storedYahooTicker = inst.yahooTicker;
      }

      const [existingCurrent, existingPrev] =
        item.scope === "analysis"
          ? await Promise.all([
              this.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
                userId,
                item.instrumentId,
                parsed.yearMonth,
              ),
              this.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
                userId,
                item.instrumentId,
                prevYearMonth,
              ),
            ])
          : await Promise.all([
              this.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
                userId,
                item.instrumentId,
                parsed.yearMonth,
              ),
              this.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
                userId,
                item.instrumentId,
                prevYearMonth,
              ),
            ]);

      const tickerChanged = storedYahooTicker !== item.yahooTicker;
      const outcome = outcomesByTicker.get(item.yahooTicker);

      if (outcome === undefined || !outcome.ok) {
        errorCount += 1;
        rows.push({
          scope: item.scope,
          instrumentId: item.instrumentId,
          instrumentName,
          instrumentIsin,
          yahooTicker: item.yahooTicker,
          tickerChanged,
          yearMonth: parsed.yearMonth,
          lastTradingDate: null,
          closePrice: null,
          returnBps: null,
          currency: null,
          isNonEurCurrency: false,
          isPartialPeriod,
          status: "error",
          hasConflict: existingCurrent !== null,
          existingClosePrice: existingCurrent?.closePrice ?? null,
          existingReturnBps: existingCurrent?.returnBps ?? null,
          existingSource: existingCurrent?.source ?? null,
          defaultSelected: false,
          selectable: false,
          errorMessage:
            outcome?.errorMessage ??
            "No se ha podido consultar este ticker en Yahoo Finance.",
        });
        continue;
      }

      const existingMonthlyByPeriod = new Map<string, ExistingMonthlyRecord>();
      if (existingCurrent !== null) {
        existingMonthlyByPeriod.set(parsed.yearMonth, {
          closePrice: existingCurrent.closePrice,
          returnBps: existingCurrent.returnBps,
          source: existingCurrent.source,
        });
      }
      if (existingPrev !== null) {
        existingMonthlyByPeriod.set(prevYearMonth, {
          closePrice: existingPrev.closePrice,
          returnBps: existingPrev.returnBps,
          source: existingPrev.source,
        });
      }

      const single = MarketHistoryAggregator.buildSingleMonthPreview({
        series: outcome.series,
        yearMonth: parsed.yearMonth,
        clock: this.clock,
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

      rows.push({
        scope: item.scope,
        instrumentId: item.instrumentId,
        instrumentName,
        instrumentIsin,
        yahooTicker: item.yahooTicker,
        tickerChanged,
        yearMonth: parsed.yearMonth,
        lastTradingDate: single.row.lastTradingDate,
        closePrice: single.row.closePrice,
        returnBps: single.row.returnBps,
        currency: single.meta.currency,
        isNonEurCurrency: single.meta.isNonEurCurrency,
        isPartialPeriod: single.isPartialPeriod,
        status: single.row.status,
        hasConflict: single.row.hasConflict,
        existingClosePrice: single.row.existingClosePrice,
        existingReturnBps: single.row.existingReturnBps,
        existingSource: single.row.existingSource,
        defaultSelected: single.row.defaultSelected,
        selectable: single.row.selectable,
        errorMessage:
          single.row.status === "no_data" ? single.row.message : null,
      });
    }

    return PreviewYahooMonthlyBatchResponseSchema.parse({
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
