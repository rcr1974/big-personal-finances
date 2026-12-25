import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  sortWatchlistInstruments,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";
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

export interface ListWatchlistInstrumentsDeps {
  readonly ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase;
  readonly instrumentRepository: WatchlistInstrumentRepository;
  readonly linkRepository: WatchlistLinkRepository;
  readonly tagRepository: WatchlistTagRepository;
  readonly annualReturnRepository: WatchlistAnnualReturnRepository;
  readonly monthlyReturnRepository: WatchlistMonthlyReturnRepository;
  readonly vehicleRepository: VehicleRepository;
}

export class ListWatchlistInstrumentsUseCase {
  private readonly deps: ListWatchlistInstrumentsDeps;

  constructor(deps: ListWatchlistInstrumentsDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<ListWatchlistInstrumentsResponseDto> {
    await this.deps.ensureWatchlistBenchmark.execute(userId);

    const [
      instruments,
      links,
      tags,
      annualStatsByInstrument,
      monthlyStatsByInstrument,
      vehicles,
    ] = await Promise.all([
      this.deps.instrumentRepository.findAll(userId),
      this.deps.linkRepository.findAll(userId),
      this.deps.tagRepository.findAll(userId),
      this.deps.annualReturnRepository.getStatsByInstrument(userId),
      this.deps.monthlyReturnRepository.getStatsByInstrument(userId),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
    ]);

    const nameById = new Map(
      instruments.map((instrument) => [instrument.id, instrument.name]),
    );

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
