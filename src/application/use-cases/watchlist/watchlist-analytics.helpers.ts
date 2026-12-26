import {
  buildPortfolioMatchIndex,
  resolvePortfolioMatch,
} from "@/application/use-cases/watchlist/watchlist-dto.mapper";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import type { QuantitativeInstrumentRefDto } from "@/shared/contracts/quantitative-analytics.contract";

export interface WatchlistAnalyticsFilters {
  readonly type?: InstrumentType | undefined;
  readonly tag?: string | undefined;
  readonly portfolioFilter?: WatchlistPortfolioFilter | undefined;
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

function groupNormalizedTagsByInstrument(
  tags: readonly WatchlistTag[],
): Map<string, Set<string>> {
  const byInstrument = new Map<string, Set<string>>();
  for (const entry of tags) {
    const existing = byInstrument.get(entry.instrumentId);
    if (existing !== undefined) {
      existing.add(entry.normalizedTag);
    } else {
      byInstrument.set(entry.instrumentId, new Set([entry.normalizedTag]));
    }
  }
  return byInstrument;
}

export function toWatchlistQuantitativeRef(
  instrument: WatchlistInstrument,
): QuantitativeInstrumentRefDto {
  return {
    id: instrument.id,
    name: instrument.name,
    isinOrTicker: instrument.isin ?? instrument.ticker,
    yahooTicker: instrument.yahooTicker,
    type: instrument.type,
    isBenchmark: instrument.isBenchmark,
  };
}

export function filterWatchlistInstrumentsForAnalytics(params: {
  readonly instruments: readonly WatchlistInstrument[];
  readonly tags: readonly WatchlistTag[];
  readonly vehicles: readonly Vehicle[];
  readonly filters?: WatchlistAnalyticsFilters | undefined;
}): WatchlistInstrument[] {
  const { instruments, tags, vehicles, filters } = params;
  const typeFilter = filters?.type;
  const tagFilter = normalizeTagFilter(filters?.tag);
  const portfolioFilter = filters?.portfolioFilter ?? "all";

  const normalizedTagsByInstrument = groupNormalizedTagsByInstrument(tags);
  const portfolioIndex = buildPortfolioMatchIndex(vehicles);

  const filtered = instruments.filter((instrument) => {
    if (typeFilter !== undefined && instrument.type !== typeFilter) {
      return false;
    }
    if (
      tagFilter !== undefined &&
      !(normalizedTagsByInstrument.get(instrument.id)?.has(tagFilter) ?? false)
    ) {
      return false;
    }
    if (portfolioFilter !== "all") {
      const { inPortfolio } = resolvePortfolioMatch(instrument, portfolioIndex);
      if (portfolioFilter === "in_portfolio" && !inPortfolio) {
        return false;
      }
      if (portfolioFilter === "not_in_portfolio" && inPortfolio) {
        return false;
      }
    }
    return true;
  });

  // Regla 9 (Spec 14): si type no está fijado y hay filtro de tag o portfolioFilter activo
  // con al menos una coincidencia, conservar MSCI World (isBenchmark) como referencia comparativa.
  const shouldPreserveBenchmark =
    typeFilter === undefined &&
    (tagFilter !== undefined || portfolioFilter !== "all") &&
    filtered.length > 0 &&
    !filtered.some((inst) => inst.isBenchmark);

  if (shouldPreserveBenchmark) {
    const systemBenchmark = instruments.find((inst) => inst.isBenchmark);
    if (systemBenchmark !== undefined) {
      filtered.push(systemBenchmark);
    }
  }

  return filtered;
}
