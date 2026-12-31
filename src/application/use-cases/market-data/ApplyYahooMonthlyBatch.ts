import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import {
  assertBatchInstrumentsExist,
  partitionUniqueBatchTargets,
} from "@/application/use-cases/market-data/yahoo-batch-helpers";
import {
  updateAnalysisInstrument,
  type AnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentMonthlyReturn,
  type InstrumentMonthlyReturn,
} from "@/domain/entities/InstrumentMonthlyReturn";
import {
  updateWatchlistInstrument,
  type WatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import {
  createWatchlistMonthlyReturn,
  type WatchlistMonthlyReturn,
} from "@/domain/entities/WatchlistMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ApplyYahooMonthlyBatchInputSchema,
  ApplyYahooMonthlyBatchResponseSchema,
  type ApplyYahooMonthlyBatchInput,
  type ApplyYahooMonthlyBatchResponseDto,
} from "@/shared/contracts/market-data.contract";

export interface ApplyYahooMonthlyBatchRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findByIds" | "update"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrumentAndYearMonth" | "upsertMany"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findByIds" | "update"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrumentAndYearMonth" | "upsertMany"
  >;
}

type ParsedBatchInput = ReturnType<
  typeof ApplyYahooMonthlyBatchInputSchema.parse
>;
type ParsedBatchItem = ParsedBatchInput["items"][number];

async function applyAnalysisBatchItem(params: {
  readonly repos: ApplyYahooMonthlyBatchRepositories;
  readonly userId: string;
  readonly yearMonth: string;
  readonly saveYahooTickers: boolean;
  readonly nowIso: string;
  readonly item: ParsedBatchItem;
  readonly analysisById: ReadonlyMap<string, AnalysisInstrument>;
}): Promise<{
  readonly entry: InstrumentMonthlyReturn;
  readonly overwritten: boolean;
  readonly tickerSaved: boolean;
}> {
  const {
    repos,
    userId,
    yearMonth,
    saveYahooTickers,
    nowIso,
    item,
    analysisById,
  } = params;
  const instrument = analysisById.get(item.instrumentId);
  if (instrument === undefined) {
    throw new NotFoundError("Instrumento de análisis no encontrado.", {
      instrumentId: item.instrumentId,
    });
  }

  const existing =
    await repos.instrumentMonthlyReturns.findByInstrumentAndYearMonth(
      userId,
      item.instrumentId,
      yearMonth,
    );

  const entry = createInstrumentMonthlyReturn({
    id: crypto.randomUUID(),
    userId,
    instrumentId: item.instrumentId,
    yearMonth,
    closePrice: item.closePrice,
    returnBps: item.returnBps,
    source: "yahoo_finance",
    updatedAt: nowIso,
  });

  let tickerSaved = false;
  if (saveYahooTickers && instrument.yahooTicker !== item.yahooTicker) {
    const updated = updateAnalysisInstrument(
      instrument,
      { yahooTicker: item.yahooTicker },
      nowIso,
    );
    await repos.analysisInstruments.update(userId, updated);
    tickerSaved = true;
  }

  return { entry, overwritten: existing !== null, tickerSaved };
}

async function applyWatchlistBatchItem(params: {
  readonly repos: ApplyYahooMonthlyBatchRepositories;
  readonly userId: string;
  readonly yearMonth: string;
  readonly saveYahooTickers: boolean;
  readonly nowIso: string;
  readonly item: ParsedBatchItem;
  readonly watchlistById: ReadonlyMap<string, WatchlistInstrument>;
}): Promise<{
  readonly entry: WatchlistMonthlyReturn;
  readonly overwritten: boolean;
  readonly tickerSaved: boolean;
}> {
  const {
    repos,
    userId,
    yearMonth,
    saveYahooTickers,
    nowIso,
    item,
    watchlistById,
  } = params;
  const instrument = watchlistById.get(item.instrumentId);
  if (instrument === undefined) {
    throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
      instrumentId: item.instrumentId,
    });
  }

  const existing =
    await repos.watchlistMonthlyReturns.findByInstrumentAndYearMonth(
      userId,
      item.instrumentId,
      yearMonth,
    );

  const entry = createWatchlistMonthlyReturn({
    id: crypto.randomUUID(),
    userId,
    instrumentId: item.instrumentId,
    yearMonth,
    closePrice: item.closePrice,
    returnBps: item.returnBps,
    source: "yahoo_finance",
    updatedAt: nowIso,
  });

  let tickerSaved = false;
  if (saveYahooTickers && instrument.yahooTicker !== item.yahooTicker) {
    const updated = updateWatchlistInstrument(
      instrument,
      { yahooTicker: item.yahooTicker },
      nowIso,
    );
    await repos.watchlistInstruments.update(userId, updated);
    tickerSaved = true;
  }

  return { entry, overwritten: existing !== null, tickerSaved };
}

export class ApplyYahooMonthlyBatchUseCase {
  private readonly unitOfWork: UnitOfWork<ApplyYahooMonthlyBatchRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ApplyYahooMonthlyBatchRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: ApplyYahooMonthlyBatchInput,
  ): Promise<ApplyYahooMonthlyBatchResponseDto> {
    const parsed = ApplyYahooMonthlyBatchInputSchema.parse(input);
    const currentYm = this.clock.currentYearMonth();

    if (YearMonth.parse(parsed.yearMonth).isAfter(currentYm)) {
      throw new ValidationError(
        "No se pueden integrar meses futuros posteriores al mes actual.",
        { yearMonth: parsed.yearMonth, currentMonth: currentYm.toString() },
      );
    }

    const { analysisIds, watchlistIds } = partitionUniqueBatchTargets(
      parsed.items,
      "Hay instrumentos duplicados en la solicitud de integración mensual.",
    );
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const [foundAnalysis, foundWatchlist] = await Promise.all([
        analysisIds.length > 0
          ? repos.analysisInstruments.findByIds(userId, analysisIds)
          : Promise.resolve([]),
        watchlistIds.length > 0
          ? repos.watchlistInstruments.findByIds(userId, watchlistIds)
          : Promise.resolve([]),
      ]);

      const analysisById = new Map(
        foundAnalysis.map((inst) => [inst.id, inst]),
      );
      const watchlistById = new Map(
        foundWatchlist.map((inst) => [inst.id, inst]),
      );
      assertBatchInstrumentsExist(parsed.items, analysisById, watchlistById);

      const analysisEntries: InstrumentMonthlyReturn[] = [];
      const watchlistEntries: WatchlistMonthlyReturn[] = [];
      let overwrittenCount = 0;
      let tickersSavedCount = 0;

      for (const item of parsed.items) {
        if (item.scope === "analysis") {
          const outcome = await applyAnalysisBatchItem({
            repos,
            userId,
            yearMonth: parsed.yearMonth,
            saveYahooTickers: parsed.saveYahooTickers,
            nowIso,
            item,
            analysisById,
          });
          analysisEntries.push(outcome.entry);
          if (outcome.overwritten) overwrittenCount += 1;
          if (outcome.tickerSaved) tickersSavedCount += 1;
        } else {
          const outcome = await applyWatchlistBatchItem({
            repos,
            userId,
            yearMonth: parsed.yearMonth,
            saveYahooTickers: parsed.saveYahooTickers,
            nowIso,
            item,
            watchlistById,
          });
          watchlistEntries.push(outcome.entry);
          if (outcome.overwritten) overwrittenCount += 1;
          if (outcome.tickerSaved) tickersSavedCount += 1;
        }
      }

      if (analysisEntries.length > 0) {
        await repos.instrumentMonthlyReturns.upsertMany(
          userId,
          analysisEntries,
        );
      }
      if (watchlistEntries.length > 0) {
        await repos.watchlistMonthlyReturns.upsertMany(
          userId,
          watchlistEntries,
        );
      }

      return parseOutputDto(ApplyYahooMonthlyBatchResponseSchema, {
        yearMonth: parsed.yearMonth,
        analysisImportedCount: analysisEntries.length,
        watchlistImportedCount: watchlistEntries.length,
        overwrittenCount,
        tickersSavedCount,
      });
    });
  }
}
