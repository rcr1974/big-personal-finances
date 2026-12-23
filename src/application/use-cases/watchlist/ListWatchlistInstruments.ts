import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type {
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { ListWatchlistInstrumentsResponseDto } from "@/shared/contracts/watchlist.contract";
import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  sortWatchlistInstruments,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";

export class ListWatchlistInstrumentsUseCase {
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

  async execute(userId: string): Promise<ListWatchlistInstrumentsResponseDto> {
    await this.ensureWatchlistBenchmark.execute(userId);

    const [
      instruments,
      links,
      tags,
      annualStatsByInstrument,
      monthlyStatsByInstrument,
      vehicles,
    ] = await Promise.all([
      this.instrumentRepository.findAll(userId),
      this.linkRepository.findAll(userId),
      this.tagRepository.findAll(userId),
      this.annualReturnRepository.getStatsByInstrument(userId),
      this.monthlyReturnRepository.getStatsByInstrument(userId),
      this.vehicleRepository.findAll(userId, { includeArchived: true }),
    ]);

    const nameById = new Map<string, string>();
    for (const instrument of instruments) {
      nameById.set(instrument.id, instrument.name);
    }

    const linksByInstrument = new Map<string, WatchlistLink[]>();
    for (const link of links) {
      const existing = linksByInstrument.get(link.instrumentId);
      if (existing !== undefined) {
        existing.push(link);
      } else {
        linksByInstrument.set(link.instrumentId, [link]);
      }
    }

    const tagsByInstrument = new Map<string, WatchlistTag[]>();
    for (const tag of tags) {
      const existing = tagsByInstrument.get(tag.instrumentId);
      if (existing !== undefined) {
        existing.push(tag);
      } else {
        tagsByInstrument.set(tag.instrumentId, [tag]);
      }
    }

    const portfolioIndex = buildPortfolioMatchIndex(vehicles);
    const sorted = sortWatchlistInstruments(instruments);

    return {
      instruments: sorted.map((instrument) =>
        toWatchlistInstrumentDto(instrument, {
          benchmarkInstrumentName:
            instrument.benchmarkInstrumentId !== null
              ? (nameById.get(instrument.benchmarkInstrumentId) ?? null)
              : null,
          portfolioMatch: resolvePortfolioMatch(instrument, portfolioIndex),
          links: linksByInstrument.get(instrument.id),
          tags: tagsByInstrument.get(instrument.id),
          stats: annualStatsByInstrument.get(instrument.id),
          monthlyStats: monthlyStatsByInstrument.get(instrument.id),
        }),
      ),
    };
  }
}
