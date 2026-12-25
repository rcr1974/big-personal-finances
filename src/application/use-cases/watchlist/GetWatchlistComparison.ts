import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
  toWatchlistInstrumentDto,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";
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
import type {
  WatchlistComparisonResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";

export interface GetWatchlistComparisonQuery {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
  readonly type?: InstrumentType | undefined;
  readonly tag?: string | undefined;
  readonly portfolioFilter?: WatchlistPortfolioFilter | undefined;
}

export interface GetWatchlistComparisonDeps {
  readonly ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase;
  readonly instrumentRepository: WatchlistInstrumentRepository;
  readonly linkRepository: WatchlistLinkRepository;
  readonly tagRepository: WatchlistTagRepository;
  readonly annualReturnRepository: WatchlistAnnualReturnRepository;
  readonly monthlyReturnRepository: WatchlistMonthlyReturnRepository;
  readonly vehicleRepository: VehicleRepository;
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
      if (entry.year < existing.firstYear) existing.firstYear = entry.year;
      if (entry.year > existing.lastYear) existing.lastYear = entry.year;
    }
  }

  const result = new Map<string, InstrumentAnnualReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, { instrumentId, ...stats });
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
      if (year < existing.firstYear) existing.firstYear = year;
      if (year > existing.lastYear) existing.lastYear = year;
    }
  }

  const result = new Map<string, InstrumentMonthlyReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, { instrumentId, ...stats });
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
    return byTag !== 0 ? byTag : a.id.localeCompare(b.id);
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

function groupLinksAndTagsByInstrument(
  links: readonly WatchlistLink[],
  tags: readonly WatchlistTag[],
): {
  readonly linksByInstrument: Map<string, WatchlistLink[]>;
  readonly tagsByInstrument: Map<string, WatchlistTag[]>;
  readonly normalizedTagsByInstrument: Map<string, Set<string>>;
} {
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

  return { linksByInstrument, tagsByInstrument, normalizedTagsByInstrument };
}

function filterComparisonDtos(
  allDtos: readonly WatchlistInstrumentDto[],
  normalizedTagsByInstrument: ReadonlyMap<string, ReadonlySet<string>>,
  query: GetWatchlistComparisonQuery | undefined,
): WatchlistInstrumentDto[] {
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

  return filteredDtos;
}

export class GetWatchlistComparisonUseCase {
  private readonly deps: GetWatchlistComparisonDeps;

  constructor(deps: GetWatchlistComparisonDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    query?: GetWatchlistComparisonQuery,
  ): Promise<WatchlistComparisonResponseDto> {
    await this.deps.ensureWatchlistBenchmark.execute(userId);

    const [instruments, links, tags, annualReturns, monthlyReturns, vehicles] =
      await Promise.all([
        this.deps.instrumentRepository.findAll(userId),
        this.deps.linkRepository.findAll(userId),
        this.deps.tagRepository.findAll(userId),
        this.deps.annualReturnRepository.findAll(userId),
        this.deps.monthlyReturnRepository.findAll(userId),
        this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      ]);

    const nameById = new Map(
      instruments.map((instrument) => [instrument.id, instrument.name]),
    );
    const { linksByInstrument, tagsByInstrument, normalizedTagsByInstrument } =
      groupLinksAndTagsByInstrument(links, tags);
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

    const filteredDtos = filterComparisonDtos(
      allDtos,
      normalizedTagsByInstrument,
      query,
    );
    const filteredIds = new Set(filteredDtos.map((dto) => dto.id));

    const comparison = InstrumentAnalyticsCalculator.buildComparison({
      instruments: filteredDtos,
      annualReturns: annualReturns.filter((e) =>
        filteredIds.has(e.instrumentId),
      ),
      monthlyReturns: monthlyReturns.filter((e) =>
        filteredIds.has(e.instrumentId),
      ),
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
