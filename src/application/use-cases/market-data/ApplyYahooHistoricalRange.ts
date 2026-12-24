import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { updateWatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ApplyYahooRangeInputSchema,
  ApplyYahooRangeResponseSchema,
  type ApplyYahooRangeInput,
  type ApplyYahooRangeResponseDto,
} from "@/shared/contracts/market-data.contract";

export interface ApplyYahooRangeRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "update"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
}

export class ApplyYahooHistoricalRangeUseCase {
  private readonly unitOfWork: UnitOfWork<ApplyYahooRangeRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ApplyYahooRangeRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: ApplyYahooRangeInput,
  ): Promise<ApplyYahooRangeResponseDto> {
    const parsed = ApplyYahooRangeInputSchema.parse(input);
    const currentYm = this.clock.currentYearMonth();
    const nowIso = this.clock.nowIso();

    if (parsed.granularity === "monthly") {
      const seenMonths = new Set<string>();
      for (const entry of parsed.entries) {
        if (seenMonths.has(entry.yearMonth)) {
          throw new ValidationError(
            `Hay meses duplicados en la solicitud (${entry.yearMonth}).`,
            { yearMonth: entry.yearMonth },
          );
        }
        seenMonths.add(entry.yearMonth);

        if (YearMonth.parse(entry.yearMonth).isAfter(currentYm)) {
          throw new ValidationError(
            "No se pueden integrar meses futuros posteriores al mes actual.",
            { yearMonth: entry.yearMonth, currentMonth: currentYm.toString() },
          );
        }
      }
    } else {
      const seenYears = new Set<number>();
      for (const entry of parsed.entries) {
        if (seenYears.has(entry.year)) {
          throw new ValidationError(
            `Hay años duplicados en la solicitud (${String(entry.year)}).`,
            { year: entry.year },
          );
        }
        seenYears.add(entry.year);

        if (entry.year > currentYm.year) {
          throw new ValidationError(
            "No se pueden integrar años futuros posteriores al año actual.",
            { year: entry.year, currentYear: currentYm.year },
          );
        }
      }
    }

    return this.unitOfWork.run(async (repos) => {
      let overwrittenCount = 0;
      let tickerSaved = false;

      if (parsed.scope === "analysis") {
        const instrument = await repos.analysisInstruments.findById(
          userId,
          parsed.instrumentId,
        );
        if (instrument === null) {
          throw new NotFoundError("Instrumento de análisis no encontrado.", {
            instrumentId: parsed.instrumentId,
          });
        }

        if (parsed.granularity === "monthly") {
          const existing = await repos.instrumentMonthlyReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          );
          const existingPeriods = new Set(existing.map((row) => row.yearMonth));
          for (const entry of parsed.entries) {
            if (existingPeriods.has(entry.yearMonth)) {
              overwrittenCount += 1;
            }
          }

          if (parsed.replaceAll) {
            await repos.instrumentMonthlyReturns.deleteByInstrument(
              userId,
              parsed.instrumentId,
            );
          }

          const entities = parsed.entries.map((entry) =>
            createInstrumentMonthlyReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: parsed.instrumentId,
              yearMonth: entry.yearMonth,
              closePrice: entry.closePrice,
              returnBps: entry.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          await repos.instrumentMonthlyReturns.upsertMany(userId, entities);
        } else {
          const existing = await repos.instrumentAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          );
          const existingYears = new Set(existing.map((row) => row.year));
          for (const entry of parsed.entries) {
            if (existingYears.has(entry.year)) {
              overwrittenCount += 1;
            }
          }

          if (parsed.replaceAll) {
            await repos.instrumentAnnualReturns.deleteByInstrument(
              userId,
              parsed.instrumentId,
            );
          }

          const entities = parsed.entries.map((entry) =>
            createInstrumentAnnualReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: parsed.instrumentId,
              year: entry.year,
              returnBps: entry.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          await repos.instrumentAnnualReturns.upsertMany(userId, entities);
        }

        if (
          parsed.saveYahooTicker &&
          instrument.yahooTicker !== parsed.yahooTicker
        ) {
          const updated = updateAnalysisInstrument(
            instrument,
            { yahooTicker: parsed.yahooTicker },
            nowIso,
          );
          await repos.analysisInstruments.update(userId, updated);
          tickerSaved = true;
        }
      } else {
        const instrument = await repos.watchlistInstruments.findById(
          userId,
          parsed.instrumentId,
        );
        if (instrument === null) {
          throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
            instrumentId: parsed.instrumentId,
          });
        }

        if (parsed.granularity === "monthly") {
          const existing = await repos.watchlistMonthlyReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          );
          const existingPeriods = new Set(existing.map((row) => row.yearMonth));
          for (const entry of parsed.entries) {
            if (existingPeriods.has(entry.yearMonth)) {
              overwrittenCount += 1;
            }
          }

          if (parsed.replaceAll) {
            await repos.watchlistMonthlyReturns.deleteByInstrument(
              userId,
              parsed.instrumentId,
            );
          }

          const entities = parsed.entries.map((entry) =>
            createWatchlistMonthlyReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: parsed.instrumentId,
              yearMonth: entry.yearMonth,
              closePrice: entry.closePrice,
              returnBps: entry.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          await repos.watchlistMonthlyReturns.upsertMany(userId, entities);
        } else {
          const existing = await repos.watchlistAnnualReturns.findByInstrument(
            userId,
            parsed.instrumentId,
          );
          const existingYears = new Set(existing.map((row) => row.year));
          for (const entry of parsed.entries) {
            if (existingYears.has(entry.year)) {
              overwrittenCount += 1;
            }
          }

          if (parsed.replaceAll) {
            await repos.watchlistAnnualReturns.deleteByInstrument(
              userId,
              parsed.instrumentId,
            );
          }

          const entities = parsed.entries.map((entry) =>
            createWatchlistAnnualReturn({
              id: crypto.randomUUID(),
              userId,
              instrumentId: parsed.instrumentId,
              year: entry.year,
              returnBps: entry.returnBps,
              source: "yahoo_finance",
              updatedAt: nowIso,
            }),
          );

          await repos.watchlistAnnualReturns.upsertMany(userId, entities);
        }

        if (
          parsed.saveYahooTicker &&
          instrument.yahooTicker !== parsed.yahooTicker
        ) {
          const updated = updateWatchlistInstrument(
            instrument,
            { yahooTicker: parsed.yahooTicker },
            nowIso,
          );
          await repos.watchlistInstruments.update(userId, updated);
          tickerSaved = true;
        }
      }

      return ApplyYahooRangeResponseSchema.parse({
        scope: parsed.scope,
        instrumentId: parsed.instrumentId,
        granularity: parsed.granularity,
        importedCount: parsed.entries.length,
        overwrittenCount,
        tickerSaved,
      });
    });
  }
}
