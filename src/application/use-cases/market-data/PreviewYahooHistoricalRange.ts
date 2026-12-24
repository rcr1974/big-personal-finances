import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import {
  MarketHistoryAggregator,
  type ExistingAnnualRecord,
  type ExistingMonthlyRecord,
} from "@/domain/services/MarketHistoryAggregator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  PreviewYahooRangeInputSchema,
  PreviewYahooRangeResponseSchema,
  type PreviewYahooRangeInput,
  type PreviewYahooRangeResponseDto,
} from "@/shared/contracts/market-data.contract";

const MAX_MONTHLY_RANGE_MONTHS = 600;

export class PreviewYahooHistoricalRangeUseCase {
  private readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById"
  >;
  private readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument"
  >;
  private readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument"
  >;
  private readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  private readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument"
  >;
  private readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument"
  >;
  private readonly marketDataProvider: MarketDataProvider;
  private readonly clock: Clock;

  constructor(
    analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">,
    instrumentAnnualReturns: Pick<
      InstrumentAnnualReturnRepository,
      "findByInstrument"
    >,
    instrumentMonthlyReturns: Pick<
      InstrumentMonthlyReturnRepository,
      "findByInstrument"
    >,
    watchlistInstruments: Pick<WatchlistInstrumentRepository, "findById">,
    watchlistAnnualReturns: Pick<
      WatchlistAnnualReturnRepository,
      "findByInstrument"
    >,
    watchlistMonthlyReturns: Pick<
      WatchlistMonthlyReturnRepository,
      "findByInstrument"
    >,
    marketDataProvider: MarketDataProvider,
    clock: Clock,
  ) {
    this.analysisInstruments = analysisInstruments;
    this.instrumentAnnualReturns = instrumentAnnualReturns;
    this.instrumentMonthlyReturns = instrumentMonthlyReturns;
    this.watchlistInstruments = watchlistInstruments;
    this.watchlistAnnualReturns = watchlistAnnualReturns;
    this.watchlistMonthlyReturns = watchlistMonthlyReturns;
    this.marketDataProvider = marketDataProvider;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: PreviewYahooRangeInput,
  ): Promise<PreviewYahooRangeResponseDto> {
    const parsed = PreviewYahooRangeInputSchema.parse(input);

    const instrument =
      parsed.scope === "analysis"
        ? await this.analysisInstruments.findById(userId, parsed.instrumentId)
        : await this.watchlistInstruments.findById(userId, parsed.instrumentId);

    if (instrument === null) {
      throw new NotFoundError(
        parsed.scope === "analysis"
          ? "Instrumento de análisis no encontrado."
          : "Instrumento de Watchlist no encontrado.",
        { scope: parsed.scope, instrumentId: parsed.instrumentId },
      );
    }

    if (parsed.granularity === "monthly") {
      const fromYm = YearMonth.parse(parsed.fromMonth);
      const toYm = YearMonth.parse(parsed.toMonth);
      if (fromYm.rangeTo(toYm).length > MAX_MONTHLY_RANGE_MONTHS) {
        throw new ValidationError(
          `El rango máximo por consulta mensual es de ${MAX_MONTHLY_RANGE_MONTHS} meses (50 años).`,
          { fromMonth: parsed.fromMonth, toMonth: parsed.toMonth },
        );
      }

      const window = MarketHistoryAggregator.resolveMonthlyRangeWindow(
        parsed.fromMonth,
        parsed.toMonth,
        this.clock,
      );

      const [series, existingRows] = await Promise.all([
        this.marketDataProvider.fetchDailySeries({
          symbol: parsed.yahooTicker,
          fromDate: window.fromDate,
          toDate: window.toDate,
        }),
        parsed.scope === "analysis"
          ? this.instrumentMonthlyReturns.findByInstrument(
              userId,
              parsed.instrumentId,
            )
          : this.watchlistMonthlyReturns.findByInstrument(
              userId,
              parsed.instrumentId,
            ),
      ]);

      const existingMonthlyByPeriod = new Map<string, ExistingMonthlyRecord>();
      for (const row of existingRows) {
        existingMonthlyByPeriod.set(row.yearMonth, {
          closePrice: row.closePrice,
          returnBps: row.returnBps,
          source: row.source,
        });
      }

      const preview = MarketHistoryAggregator.buildMonthlyRangePreview({
        series,
        fromMonth: parsed.fromMonth,
        toMonth: parsed.toMonth,
        clock: this.clock,
        existingMonthlyByPeriod,
      });

      return PreviewYahooRangeResponseSchema.parse({
        scope: parsed.scope,
        instrumentId: parsed.instrumentId,
        instrumentName: instrument.name,
        granularity: "monthly",
        ...preview,
      });
    }

    const window = MarketHistoryAggregator.resolveAnnualRangeWindow(
      parsed.fromYear,
      parsed.toYear,
      this.clock,
    );

    const [series, existingRows] = await Promise.all([
      this.marketDataProvider.fetchDailySeries({
        symbol: parsed.yahooTicker,
        fromDate: window.fromDate,
        toDate: window.toDate,
      }),
      parsed.scope === "analysis"
        ? this.instrumentAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          )
        : this.watchlistAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          ),
    ]);

    const existingAnnualByYear = new Map<number, ExistingAnnualRecord>();
    for (const row of existingRows) {
      existingAnnualByYear.set(row.year, {
        returnBps: row.returnBps,
        source: row.source,
      });
    }

    const preview = MarketHistoryAggregator.buildAnnualRangePreview({
      series,
      fromYear: parsed.fromYear,
      toYear: parsed.toYear,
      clock: this.clock,
      existingAnnualByYear,
    });

    return PreviewYahooRangeResponseSchema.parse({
      scope: parsed.scope,
      instrumentId: parsed.instrumentId,
      instrumentName: instrument.name,
      granularity: "annual",
      ...preview,
    });
  }
}
