import { useMemo, useState } from "react";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import {
  useWatchlistComparison,
  type WatchlistComparisonQueryParams,
} from "@/ui/api/watchlist.api";
import {
  assignInstrumentColors,
  matchesInstrumentSearch,
} from "@/ui/components/domain/historical/historical-utils";
import {
  resolveComparisonQueryErrors,
  useHistoricalComparisonFilters,
  useSyncHistoricalRangeAnchor,
} from "@/ui/components/domain/historical/useHistoricalComparisonFilters";

export function useWatchlistComparisonData() {
  const filters = useHistoricalComparisonFilters();
  const [selectedType, setSelectedType] = useState<InstrumentType | undefined>(
    undefined,
  );
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);
  const [portfolioFilter, setPortfolioFilter] =
    useState<WatchlistPortfolioFilter>("all");

  const comparisonQueryParams = useMemo<WatchlistComparisonQueryParams>(
    () => ({
      ...filters.rangeQueryParams,
      type: selectedType,
      tag: selectedTag,
      portfolioFilter,
    }),
    [filters.rangeQueryParams, selectedType, selectedTag, portfolioFilter],
  );

  const comparisonQuery = useWatchlistComparison(comparisonQueryParams, {
    keepPrevious: filters.hasSettledInitialView,
  });
  const isAwaitingPresetAnchor = useSyncHistoricalRangeAnchor(
    comparisonQuery.data,
    filters,
  );

  const allRows = useMemo(
    () => comparisonQuery.data?.rows ?? [],
    [comparisonQuery.data],
  );
  const years = useMemo(
    () => comparisonQuery.data?.years ?? [],
    [comparisonQuery.data],
  );
  const availableTags = useMemo(
    () => comparisonQuery.data?.availableTags ?? [],
    [comparisonQuery.data],
  );
  const colorByInstrumentId = useMemo(
    () => assignInstrumentColors(allRows),
    [allRows],
  );
  const filteredTableRows = useMemo(() => {
    if (filters.searchQuery.trim().length === 0) {
      return allRows;
    }
    return allRows.filter((row) =>
      matchesInstrumentSearch(row.instrument, filters.searchQuery),
    );
  }, [allRows, filters.searchQuery]);

  const allInstruments = useMemo(
    () => allRows.map((row) => row.instrument),
    [allRows],
  );

  const hasActiveCatalogFilters =
    selectedType !== undefined ||
    selectedTag !== undefined ||
    portfolioFilter !== "all";
  const hasAnyFilter =
    hasActiveCatalogFilters || filters.searchQuery.trim().length > 0;

  function handleClearAllFilters() {
    setSelectedType(undefined);
    setSelectedTag(undefined);
    setPortfolioFilter("all");
    filters.setSearchQuery("");
  }

  function handleToggleTag(tag: string) {
    setSelectedTag((prev) => (prev === tag ? undefined : tag));
  }

  const isInitialLoading =
    (comparisonQuery.isLoading && comparisonQuery.data === undefined) ||
    isAwaitingPresetAnchor;
  const { pageError, staleRefreshError } = resolveComparisonQueryErrors({
    isError: comparisonQuery.isError,
    hasData: comparisonQuery.data !== undefined,
    error: comparisonQuery.error,
    loadFallback: "No se pudo cargar la Watchlist de instrumentos.",
    refreshFallback: "No se pudo actualizar la Watchlist de instrumentos.",
  });

  const isCatalogEmpty =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 0 &&
    !hasActiveCatalogFilters;
  const isFilteredEmpty =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 0 &&
    hasActiveCatalogFilters;
  const onlyBenchmarkExists =
    !isInitialLoading &&
    pageError === null &&
    !hasActiveCatalogFilters &&
    allRows.length === 1 &&
    allRows[0]?.instrument.isBenchmark === true;

  return {
    filters,
    comparisonQuery,
    selectedType,
    setSelectedType,
    selectedTag,
    handleToggleTag,
    portfolioFilter,
    setPortfolioFilter,
    hasActiveCatalogFilters,
    hasAnyFilter,
    handleClearAllFilters,
    allRows,
    filteredTableRows,
    allInstruments,
    years,
    availableTags,
    colorByInstrumentId,
    isInitialLoading,
    pageError,
    staleRefreshError,
    isCatalogEmpty,
    isFilteredEmpty,
    onlyBenchmarkExists,
  };
}
