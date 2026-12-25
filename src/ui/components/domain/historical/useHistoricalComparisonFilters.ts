import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  computePresetYearRange,
  type HistoricalComparisonRowLike,
  type HistoricalRangePreset,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";

export interface YearRangeBounds {
  readonly fromYear: number;
  readonly toYear: number;
}

export interface AnchorYearRange {
  readonly minYear: number | null;
  readonly maxYear: number | null;
}

export interface ComparisonRangeMetadata {
  readonly availableMinYear: number | null;
  readonly availableMaxYear: number | null;
}

export function computeDefaultBatchYear(
  availableMaxYear: number | null | undefined,
): number {
  if (availableMaxYear !== null && availableMaxYear !== undefined) {
    return Math.min(2100, availableMaxYear + 1);
  }
  return new Date().getFullYear();
}

export function extractBatchExistingYears(
  rows: readonly HistoricalComparisonRowLike[],
): number[] {
  const recordedYears = new Set<number>();
  for (const row of rows) {
    for (const cell of Object.values(row.cellsByYear)) {
      if (cell.returnBps !== null) {
        recordedYears.add(cell.year);
      }
    }
  }
  return Array.from(recordedYears).sort((a, b) => a - b);
}

export function formatActiveRangeLabel(params: {
  readonly rangePreset: HistoricalRangePreset;
  readonly customRange: YearRangeBounds | null;
  readonly years: readonly number[];
}): string {
  const { rangePreset, customRange, years } = params;
  if (rangePreset === "custom" && customRange !== null) {
    return `Personalizado (${customRange.fromYear}–${customRange.toYear})`;
  }
  if (years.length > 0) {
    const first = years[0];
    const last = years[years.length - 1];
    if (first !== undefined && last !== undefined) {
      return `Personalizado (${first}–${last})`;
    }
  }
  return "Personalizado";
}

export function resolveComparisonQueryErrors(params: {
  readonly isError: boolean;
  readonly hasData: boolean;
  readonly error: unknown;
  readonly loadFallback: string;
  readonly refreshFallback: string;
}): {
  readonly pageError: string | null;
  readonly staleRefreshError: string | null;
} {
  if (!params.isError) {
    return { pageError: null, staleRefreshError: null };
  }
  const message = params.error instanceof Error ? params.error.message : null;
  if (!params.hasData) {
    return {
      pageError: message ?? params.loadFallback,
      staleRefreshError: null,
    };
  }
  return {
    pageError: null,
    staleRefreshError: message ?? params.refreshFallback,
  };
}

function useCustomRangePopover(params: {
  readonly anchorRange: AnchorYearRange;
  readonly onRangeApplied: () => void;
}) {
  const { anchorRange, onRangeApplied } = params;
  const [customRange, setCustomRange] = useState<YearRangeBounds | null>(null);
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [customFromDraft, setCustomFromDraft] = useState("");
  const [customToDraft, setCustomToDraft] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  const handleOpenCustomPopover = useCallback(
    (nextOpen: boolean, years: readonly number[]) => {
      setCustomPopoverOpen(nextOpen);
      if (!nextOpen) {
        return;
      }
      const fallbackFrom =
        customRange?.fromYear ??
        years[0] ??
        anchorRange.minYear ??
        new Date().getFullYear() - 9;
      const fallbackTo =
        customRange?.toYear ??
        years[years.length - 1] ??
        anchorRange.maxYear ??
        new Date().getFullYear();
      setCustomFromDraft(String(fallbackFrom));
      setCustomToDraft(String(fallbackTo));
      setCustomError(null);
    },
    [customRange, anchorRange],
  );

  const handleApplyCustomRange = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const fromYear = parseYearInput(customFromDraft);
      const toYear = parseYearInput(customToDraft);
      if (fromYear === null || toYear === null) {
        setCustomError("Introduce años válidos entre 1900 y 2100.");
        return;
      }
      if (fromYear > toYear) {
        setCustomError("El año inicial no puede ser mayor que el año final.");
        return;
      }
      setCustomError(null);
      setCustomRange({ fromYear, toYear });
      onRangeApplied();
      setCustomPopoverOpen(false);
    },
    [customFromDraft, customToDraft, onRangeApplied],
  );

  return {
    customRange,
    customPopoverOpen,
    setCustomPopoverOpen,
    customFromDraft,
    setCustomFromDraft,
    customToDraft,
    setCustomToDraft,
    customError,
    setCustomError,
    handleOpenCustomPopover,
    handleApplyCustomRange,
  };
}

export function useHistoricalComparisonFilters() {
  const [rangePreset, setRangePreset] = useState<HistoricalRangePreset>("10y");
  const [anchorRange, setAnchorRange] = useState<AnchorYearRange>({
    minYear: null,
    maxYear: null,
  });
  const [hasSettledInitialView, setHasSettledInitialView] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyCommonYears, setOnlyCommonYears] = useState(false);

  const selectCustomPreset = useCallback(() => {
    setRangePreset("custom");
  }, []);

  const customPopover = useCustomRangePopover({
    anchorRange,
    onRangeApplied: selectCustomPreset,
  });

  const rangeQueryParams = useMemo(() => {
    if (rangePreset === "custom" && customPopover.customRange !== null) {
      return {
        fromYear: customPopover.customRange.fromYear,
        toYear: customPopover.customRange.toYear,
        onlyCommonYears,
      };
    }
    if (rangePreset === "5y" || rangePreset === "10y") {
      const { fromYear, toYear } = computePresetYearRange(
        rangePreset,
        anchorRange.minYear,
        anchorRange.maxYear,
      );
      return { fromYear, toYear, onlyCommonYears };
    }
    return { onlyCommonYears };
  }, [rangePreset, customPopover.customRange, anchorRange, onlyCommonYears]);

  const needsPresetAnchor =
    (rangePreset === "5y" || rangePreset === "10y") &&
    anchorRange.maxYear === null;

  return {
    ...customPopover,
    rangePreset,
    setRangePreset,
    anchorRange,
    setAnchorRange,
    hasSettledInitialView,
    setHasSettledInitialView,
    searchQuery,
    setSearchQuery,
    onlyCommonYears,
    setOnlyCommonYears,
    rangeQueryParams,
    needsPresetAnchor,
  };
}

export type HistoricalComparisonFiltersState = ReturnType<
  typeof useHistoricalComparisonFilters
>;

export function useSyncHistoricalRangeAnchor(
  data: ComparisonRangeMetadata | undefined,
  filters: Pick<
    HistoricalComparisonFiltersState,
    "needsPresetAnchor" | "setAnchorRange" | "setHasSettledInitialView"
  >,
): boolean {
  const { needsPresetAnchor, setAnchorRange, setHasSettledInitialView } =
    filters;
  const isAwaitingPresetAnchor =
    needsPresetAnchor && data !== undefined && data.availableMaxYear !== null;

  useEffect(() => {
    if (data === undefined) {
      return;
    }
    setAnchorRange((prev) => {
      if (
        prev.minYear === data.availableMinYear &&
        prev.maxYear === data.availableMaxYear
      ) {
        return prev;
      }
      return {
        minYear: data.availableMinYear,
        maxYear: data.availableMaxYear,
      };
    });
    if (!isAwaitingPresetAnchor) {
      setHasSettledInitialView(true);
    }
  }, [data, isAwaitingPresetAnchor, setAnchorRange, setHasSettledInitialView]);

  return isAwaitingPresetAnchor;
}
