import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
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
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import type { WatchlistComparisonResponseDto } from "@/shared/contracts/watchlist.contract";
import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";

export interface GetWatchlistComparisonQuery {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
  readonly type?: InstrumentType | undefined;
  readonly tag?: string | undefined;
  readonly portfolioFilter?: WatchlistPortfolioFilter | undefined;
}

function buildAnnualStatsByInstrument(
  annualReturns: readonly WatchlistAnnualReturn[],
): Map<string, InstrumentAnnualReturnStats> {
  const statsMap = new Map<
    string,
    { count: number; firstYear: number; lastYear: number }
  >();

  for (const entry of annualReturns) {
    const existing = statsMap.get(entry.instrumentId);
    if (existing === undefined) {
      statsMap.set(entry.instrumentId, {
        count: 1,
        firstYear: entry.year,
        lastYear: entry.year,
      });
    } else {
      existing.count += 1;
      if (entry.year < existing.firstYear) {
        existing.firstYear = entry.year;
      }
      if (entry.year > existing.lastYear) {
        existing.lastYear = entry.year;
      }
    }
  }

  const result = new Map<string, InstrumentAnnualReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, {
      instrumentId,
      count: stats.count,
      firstYear: stats.firstYear,
      lastYear: stats.lastYear,
    });
  }
  return result;
}

function buildMonthlyStatsByInstrument(
  monthlyReturns: readonly WatchlistMonthlyReturn[],
): Map<string, InstrumentMonthlyReturnStats> {
  const statsMap = new Map<
    string,
    { count: number; firstYear: number; lastYear: number }
  >();

  for (const entry of monthlyReturns) {
    const year = YearMonth.parse(entry.yearMonth).year;
    const existing = statsMap.get(entry.instrumentId);
    if (existing === undefined) {
      statsMap.set(entry.instrumentId, {
        count: 1,
        firstYear: year,
        lastYear: year,
      });
    } else {
      existing.count += 1;
      if (year < existing.firstYear) {
        existing.firstYear = year;
      }
      if (year > existing.lastYear) {
        existing.lastYear = year;
      }
    }
  }

  const result = new Map<string, InstrumentMonthlyReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, {
      instrumentId,
      count: stats.count,
      firstYear: stats.firstYear,
      lastYear: stats.lastYear,
    });
  }
  return result;
}

function normalizeTagFilter(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const collapsed = raw.trim().replace(/\s+/g, " ");
  return collapsed.length > 0
    ? collapsed.toLocaleLowerCase("es-ES")
    : undefined;
}

function collectAvailableTags(tags: readonly WatchlistTag[]): string[] {
  const sortedRaw = [...tags].sort((a, b) => {
    const byTag = a.tag.localeCompare(b.tag, "es-ES", { caseFirst: "upper" });
    if (byTag !== 0) {
      return byTag;
    }
    return a.id.localeCompare(b.id);
  });

  const labelByNormalized = new Map<string, string>();
  for (const entry of sortedRaw) {
    if (!labelByNormalized.has(entry.normalizedTag)) {
      labelByNormalized.set(entry.normalizedTag, entry.tag);
    }
  }

  return [...labelByNormalized.values()].sort((a, b) =>
    a.localeCompare(b, "es-ES", { sensitivity: "base" }),
  );
}

export class GetWatchlistComparisonUseCase {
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
    query?: GetWatchlistComparisonQuery,
  ): Promise<WatchlistComparisonResponseDto> {
    await this.ensureWatchlistBenchmark.execute(userId);

    const [instruments, links, tags, annualReturns, monthlyReturns, vehicles] =
      await Promise.all([
        this.instrumentRepository.findAll(userId),
        this.linkRepository.findAll(userId),
        this.tagRepository.findAll(userId),
        this.annualReturnRepository.findAll(userId),
        this.monthlyReturnRepository.findAll(userId),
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
    const normalizedTagsByInstrument = new Map<string, Set<string>>();
    for (const tag of tags) {
      const existingList = tagsByInstrument.get(tag.instrumentId);
      if (existingList !== undefined) {
        existingList.push(tag);
      } else {
        tagsByInstrument.set(tag.instrumentId, [tag]);
      }

      const existingSet = normalizedTagsByInstrument.get(tag.instrumentId);
      if (existingSet !== undefined) {
        existingSet.add(tag.normalizedTag);
      } else {
        normalizedTagsByInstrument.set(
          tag.instrumentId,
          new Set([tag.normalizedTag]),
        );
      }
    }

    const availableTags = collectAvailableTags(tags);
    const annualStatsByInstrument = buildAnnualStatsByInstrument(annualReturns);
    const monthlyStatsByInstrument =
      buildMonthlyStatsByInstrument(monthlyReturns);
    const portfolioIndex = buildPortfolioMatchIndex(vehicles);

    const allDtos = instruments.map((instrument) =>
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
    );

    const typeFilter = query?.type;
    const tagFilter = normalizeTagFilter(query?.tag);
    const portfolioFilter = query?.portfolioFilter ?? "all";

    const filteredDtos = allDtos.filter((dto) => {
      if (typeFilter !== undefined && dto.type !== typeFilter) {
        return false;
      }
      if (
        tagFilter !== undefined &&
        !(normalizedTagsByInstrument.get(dto.id)?.has(tagFilter) ?? false)
      ) {
        return false;
      }
      if (portfolioFilter === "in_portfolio" && !dto.inPortfolio) {
        return false;
      }
      if (portfolioFilter === "not_in_portfolio" && dto.inPortfolio) {
        return false;
      }
      return true;
    });

    // Regla 9 (Spec 14): si type no está fijado y hay filtro de tag o portfolioFilter activo
    // con al menos una coincidencia, conservar MSCI World (isBenchmark) como referencia comparativa.
    const shouldPreserveBenchmark =
      typeFilter === undefined &&
      (tagFilter !== undefined || portfolioFilter !== "all") &&
      filteredDtos.length > 0 &&
      !filteredDtos.some((dto) => dto.isBenchmark);

    if (shouldPreserveBenchmark) {
      const systemBenchmark = allDtos.find((dto) => dto.isBenchmark);
      if (systemBenchmark !== undefined) {
        filteredDtos.push(systemBenchmark);
      }
    }

    const filteredIds = new Set(filteredDtos.map((dto) => dto.id));
    const scopedAnnualReturns = annualReturns.filter((entry) =>
      filteredIds.has(entry.instrumentId),
    );
    const scopedMonthlyReturns = monthlyReturns.filter((entry) =>
      filteredIds.has(entry.instrumentId),
    );

    const comparison = InstrumentAnalyticsCalculator.buildComparison({
      instruments: filteredDtos,
      annualReturns: scopedAnnualReturns,
      monthlyReturns: scopedMonthlyReturns,
      fromYear: query?.fromYear,
      toYear: query?.toYear,
      onlyCommonYears: query?.onlyCommonYears ?? false,
    });

    return {
      ...comparison,
      availableTags,
    };
  }
}
