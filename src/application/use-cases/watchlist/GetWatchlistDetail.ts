import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type {
  InstrumentAnnualReturnStats,
  InstrumentMonthlyReturnStats,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import { InstrumentAnalyticsCalculator } from "@/domain/services/InstrumentAnalyticsCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { WatchlistDetailResponseDto } from "@/shared/contracts/watchlist.contract";
import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export interface GetWatchlistDetailQuery {
  readonly year?: number | undefined;
}

function summarizeAnnualStats(
  instrumentId: string,
  entries: readonly WatchlistAnnualReturn[],
): InstrumentAnnualReturnStats | undefined {
  if (entries.length === 0) {
    return undefined;
  }
  let firstYear: number | null = null;
  let lastYear: number | null = null;
  for (const entry of entries) {
    if (firstYear === null || entry.year < firstYear) {
      firstYear = entry.year;
    }
    if (lastYear === null || entry.year > lastYear) {
      lastYear = entry.year;
    }
  }
  return {
    instrumentId,
    count: entries.length,
    firstYear,
    lastYear,
  };
}

function summarizeMonthlyStats(
  instrumentId: string,
  entries: readonly WatchlistMonthlyReturn[],
): InstrumentMonthlyReturnStats | undefined {
  if (entries.length === 0) {
    return undefined;
  }
  let firstYear: number | null = null;
  let lastYear: number | null = null;
  for (const entry of entries) {
    const year = YearMonth.parse(entry.yearMonth).year;
    if (firstYear === null || year < firstYear) {
      firstYear = year;
    }
    if (lastYear === null || year > lastYear) {
      lastYear = year;
    }
  }
  return {
    instrumentId,
    count: entries.length,
    firstYear,
    lastYear,
  };
}

export class GetWatchlistDetailUseCase {
  private readonly ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase;
  private readonly instrumentRepository: WatchlistInstrumentRepository;
  private readonly linkRepository: WatchlistLinkRepository;
  private readonly tagRepository: WatchlistTagRepository;
  private readonly annualReturnRepository: WatchlistAnnualReturnRepository;
  private readonly monthlyReturnRepository: WatchlistMonthlyReturnRepository;
  private readonly vehicleRepository: VehicleRepository;

  constructor(
    ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase,
    instrumentRepository: WatchlistInstrumentRepository,
    linkRepository: WatchlistLinkRepository,
    tagRepository: WatchlistTagRepository,
    annualReturnRepository: WatchlistAnnualReturnRepository,
    monthlyReturnRepository: WatchlistMonthlyReturnRepository,
    vehicleRepository: VehicleRepository,
  ) {
    this.ensureWatchlistBenchmark = ensureWatchlistBenchmark;
    this.instrumentRepository = instrumentRepository;
    this.linkRepository = linkRepository;
    this.tagRepository = tagRepository;
    this.annualReturnRepository = annualReturnRepository;
    this.monthlyReturnRepository = monthlyReturnRepository;
    this.vehicleRepository = vehicleRepository;
  }

  async execute(
    userId: string,
    instrumentId: string,
    query?: GetWatchlistDetailQuery,
  ): Promise<WatchlistDetailResponseDto> {
    if (
      query?.year !== undefined &&
      (!Number.isSafeInteger(query.year) ||
        query.year < MIN_ANALYSIS_YEAR ||
        query.year > MAX_ANALYSIS_YEAR)
    ) {
      throw new ValidationError(
        `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
        { field: "year", value: query.year },
      );
    }

    await this.ensureWatchlistBenchmark.execute(userId);

    const instrument = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );
    if (instrument === null) {
      throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
        instrumentId,
      });
    }

    const [
      links,
      tags,
      annualReturns,
      monthlyReturns,
      vehicles,
      benchmarkInstrument,
    ] = await Promise.all([
      this.linkRepository.findByInstrument(userId, instrumentId),
      this.tagRepository.findByInstrument(userId, instrumentId),
      this.annualReturnRepository.findByInstrument(userId, instrumentId),
      this.monthlyReturnRepository.findByInstrument(userId, instrumentId),
      this.vehicleRepository.findAll(userId, { includeArchived: true }),
      instrument.benchmarkInstrumentId !== null
        ? this.instrumentRepository.findById(
            userId,
            instrument.benchmarkInstrumentId,
          )
        : Promise.resolve(null),
    ]);

    const portfolioIndex = buildPortfolioMatchIndex(vehicles);
    const instrumentDto = toWatchlistInstrumentDto(instrument, {
      benchmarkInstrumentName: benchmarkInstrument?.name ?? null,
      portfolioMatch: resolvePortfolioMatch(instrument, portfolioIndex),
      links,
      tags,
      stats: summarizeAnnualStats(instrumentId, annualReturns),
      monthlyStats: summarizeMonthlyStats(instrumentId, monthlyReturns),
    });

    return InstrumentAnalyticsCalculator.buildDetail({
      instrument: instrumentDto,
      annualReturns,
      monthlyReturns,
      selectedYear: query?.year,
    });
  }
}
