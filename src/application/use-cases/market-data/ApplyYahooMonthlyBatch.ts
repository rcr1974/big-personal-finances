import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentMonthlyReturn,
  type InstrumentMonthlyReturn,
} from "@/domain/entities/InstrumentMonthlyReturn";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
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
    const targetYm = YearMonth.parse(parsed.yearMonth);

    if (targetYm.isAfter(currentYm)) {
      throw new ValidationError(
        "No se pueden integrar meses futuros posteriores al mes actual.",
        { yearMonth: parsed.yearMonth, currentMonth: currentYm.toString() },
      );
    }

    const seenTargets = new Set<string>();
    const analysisIds: string[] = [];
    const watchlistIds: string[] = [];

    for (const item of parsed.items) {
      const targetKey = `${item.scope}::${item.instrumentId}`;
      if (seenTargets.has(targetKey)) {
        throw new ValidationError(
          "Hay instrumentos duplicados en la solicitud de integración mensual.",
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

      const analysisEntries: InstrumentMonthlyReturn[] = [];
      const watchlistEntries: WatchlistMonthlyReturn[] = [];
      let overwrittenCount = 0;
      let tickersSavedCount = 0;

      for (const item of parsed.items) {
        if (item.scope === "analysis") {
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
              parsed.yearMonth,
            );
          if (existing !== null) {
            overwrittenCount += 1;
          }

          analysisEntries.push(
            createInstrumentMonthlyReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: item.instrumentId,
              yearMonth: parsed.yearMonth,
              closePrice: item.closePrice,
              returnBps: item.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          if (
            parsed.saveYahooTickers &&
            instrument.yahooTicker !== item.yahooTicker
          ) {
            const updated = updateAnalysisInstrument(
              instrument,
              { yahooTicker: item.yahooTicker },
              nowIso,
            );
            await repos.analysisInstruments.update(userId, updated);
            tickersSavedCount += 1;
          }
        } else {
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
              parsed.yearMonth,
            );
          if (existing !== null) {
            overwrittenCount += 1;
          }

          watchlistEntries.push(
            createWatchlistMonthlyReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: item.instrumentId,
              yearMonth: parsed.yearMonth,
              closePrice: item.closePrice,
              returnBps: item.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          if (
            parsed.saveYahooTickers &&
            instrument.yahooTicker !== item.yahooTicker
          ) {
            const updated = updateWatchlistInstrument(
              instrument,
              { yahooTicker: item.yahooTicker },
              nowIso,
            );
            await repos.watchlistInstruments.update(userId, updated);
            tickersSavedCount += 1;
          }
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

      return ApplyYahooMonthlyBatchResponseSchema.parse({
        yearMonth: parsed.yearMonth,
        analysisImportedCount: analysisEntries.length,
        watchlistImportedCount: watchlistEntries.length,
        overwrittenCount,
        tickersSavedCount,
      });
    });
  }
}
