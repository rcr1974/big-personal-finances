import { parseOutputDto } from "@/application/helpers/parse-output-dto";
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

export interface PreviewYahooHistoricalRangeDeps {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument"
  >;
  readonly marketDataProvider: MarketDataProvider;
  readonly clock: Clock;
}

type ParsedRangeInput = ReturnType<typeof PreviewYahooRangeInputSchema.parse>;

export class PreviewYahooHistoricalRangeUseCase {
  private readonly deps: PreviewYahooHistoricalRangeDeps;

  constructor(deps: PreviewYahooHistoricalRangeDeps) {
    this.deps = deps;
  }

  private async previewMonthlyRange(
    userId: string,
    instrumentName: string,
    parsed: Extract<ParsedRangeInput, { granularity: "monthly" }>,
  ): Promise<PreviewYahooRangeResponseDto> {
    const fromYm = YearMonth.parse(parsed.fromMonth);
    const toYm = YearMonth.parse(parsed.toMonth);
    const monthsCount =
      (toYm.year - fromYm.year) * 12 + (toYm.month - fromYm.month) + 1;
    if (monthsCount > MAX_MONTHLY_RANGE_MONTHS) {
      throw new ValidationError(
        `El rango máximo por consulta mensual es de ${MAX_MONTHLY_RANGE_MONTHS} meses (50 años).`,
        { fromMonth: parsed.fromMonth, toMonth: parsed.toMonth },
      );
    }

    const window = MarketHistoryAggregator.resolveMonthlyRangeWindow(
      parsed.fromMonth,
      parsed.toMonth,
      this.deps.clock,
    );

    const [series, existingRows] = await Promise.all([
      this.deps.marketDataProvider.fetchDailySeries({
        symbol: parsed.yahooTicker,
        fromDate: window.fromDate,
        toDate: window.toDate,
      }),
      parsed.scope === "analysis"
        ? this.deps.instrumentMonthlyReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          )
        : this.deps.watchlistMonthlyReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          ),
    ]);

    const existingMonthlyByPeriod = new Map<string, ExistingMonthlyRecord>(
      existingRows.map((row) => [
        row.yearMonth,
        {
          closePrice: row.closePrice,
          returnBps: row.returnBps,
          source: row.source,
        },
      ]),
    );

    const preview = MarketHistoryAggregator.buildMonthlyRangePreview({
      series,
      fromMonth: parsed.fromMonth,
      toMonth: parsed.toMonth,
      clock: this.deps.clock,
      existingMonthlyByPeriod,
    });

    return parseOutputDto(PreviewYahooRangeResponseSchema, {
      scope: parsed.scope,
      instrumentId: parsed.instrumentId,
      instrumentName,
      granularity: "monthly",
      ...preview,
    });
  }

  private async previewAnnualRange(
    userId: string,
    instrumentName: string,
    parsed: Extract<ParsedRangeInput, { granularity: "annual" }>,
  ): Promise<PreviewYahooRangeResponseDto> {
    const window = MarketHistoryAggregator.resolveAnnualRangeWindow(
      parsed.fromYear,
      parsed.toYear,
      this.deps.clock,
    );

    const [series, existingRows] = await Promise.all([
      this.deps.marketDataProvider.fetchDailySeries({
        symbol: parsed.yahooTicker,
        fromDate: window.fromDate,
        toDate: window.toDate,
      }),
      parsed.scope === "analysis"
        ? this.deps.instrumentAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          )
        : this.deps.watchlistAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          ),
    ]);

    const existingAnnualByYear = new Map<number, ExistingAnnualRecord>(
      existingRows.map((row) => [
        row.year,
        { returnBps: row.returnBps, source: row.source },
      ]),
    );

    const preview = MarketHistoryAggregator.buildAnnualRangePreview({
      series,
      fromYear: parsed.fromYear,
      toYear: parsed.toYear,
      clock: this.deps.clock,
      existingAnnualByYear,
    });

    return parseOutputDto(PreviewYahooRangeResponseSchema, {
      scope: parsed.scope,
      instrumentId: parsed.instrumentId,
      instrumentName,
      granularity: "annual",
      ...preview,
    });
  }

  async execute(
    userId: string,
    input: PreviewYahooRangeInput,
  ): Promise<PreviewYahooRangeResponseDto> {
    const parsed = PreviewYahooRangeInputSchema.parse(input);

    const instrument =
      parsed.scope === "analysis"
        ? await this.deps.analysisInstruments.findById(
            userId,
            parsed.instrumentId,
          )
        : await this.deps.watchlistInstruments.findById(
            userId,
            parsed.instrumentId,
          );

    if (instrument === null) {
      throw new NotFoundError(
        parsed.scope === "analysis"
          ? "Instrumento de análisis no encontrado."
          : "Instrumento de Watchlist no encontrado.",
        { scope: parsed.scope, instrumentId: parsed.instrumentId },
      );
    }

    if (parsed.granularity === "monthly") {
      return this.previewMonthlyRange(userId, instrument.name, parsed);
    }

    return this.previewAnnualRange(userId, instrument.name, parsed);
  }
}
