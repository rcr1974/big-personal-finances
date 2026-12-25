import { useMemo } from "react";
import {
  type InstrumentComparisonQueryParams,
  useInstrumentComparison,
} from "@/ui/api/instruments.api";
import {
  assignInstrumentColors,
  matchesInstrumentSearch,
} from "@/ui/components/domain/historical/historical-utils";
import {
  resolveComparisonQueryErrors,
  useHistoricalComparisonFilters,
  useSyncHistoricalRangeAnchor,
} from "@/ui/components/domain/historical/useHistoricalComparisonFilters";

export function useAnalysisComparisonData() {
  const filters = useHistoricalComparisonFilters();

  const comparisonQueryParams = useMemo<InstrumentComparisonQueryParams>(
    () => filters.rangeQueryParams,
    [filters.rangeQueryParams],
  );

  const comparisonQuery = useInstrumentComparison(comparisonQueryParams, {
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
  const usedVehicleIds = useMemo(
    () =>
      allInstruments
        .map((item) => item.linkedVehicleId)
        .filter((id): id is string => id !== null),
    [allInstruments],
  );

  const isInitialLoading =
    (comparisonQuery.isLoading && comparisonQuery.data === undefined) ||
    isAwaitingPresetAnchor;
  const { pageError, staleRefreshError } = resolveComparisonQueryErrors({
    isError: comparisonQuery.isError,
    hasData: comparisonQuery.data !== undefined,
    error: comparisonQuery.error,
    loadFallback: "No se pudo cargar el análisis de instrumentos.",
    refreshFallback: "No se pudo actualizar el análisis de instrumentos.",
  });

  const isPageEmpty =
    !isInitialLoading && pageError === null && allRows.length === 0;
  const onlyBenchmarkExists =
    !isInitialLoading &&
    pageError === null &&
    allRows.length === 1 &&
    allRows[0]?.instrument.isBenchmark === true;

  return {
    filters,
    comparisonQuery,
    allRows,
    filteredTableRows,
    allInstruments,
    usedVehicleIds,
    years,
    colorByInstrumentId,
    isInitialLoading,
    pageError,
    staleRefreshError,
    isPageEmpty,
    onlyBenchmarkExists,
  };
}
