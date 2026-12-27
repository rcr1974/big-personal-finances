import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  SuggestedMonthlyCloseValuationDto,
  SuggestMonthlyCloseValuationsResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { useSuggestMonthlyCloseValuations } from "@/ui/api/monthly-close.api";

export interface UseMonthlyCloseYahooSuggestDialogOptions {
  readonly open: boolean;
  readonly yearMonth: string;
}

function toggleSetValue(prev: ReadonlySet<string>, value: string): Set<string> {
  const next = new Set(prev);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  return next;
}

function resolveSuggestError(err: unknown): string {
  return err instanceof Error && err.message.length > 0
    ? err.message
    : "No se pudieron obtener valoraciones sugeridas desde Yahoo Finance.";
}

export function useMonthlyCloseYahooSuggestDialog({
  open,
  yearMonth,
}: UseMonthlyCloseYahooSuggestDialogOptions) {
  const suggestMutation = useSuggestMonthlyCloseValuations();
  const mutateAsyncRef = useRef(suggestMutation.mutateAsync);
  mutateAsyncRef.current = suggestMutation.mutateAsync;

  const requestSeqRef = useRef(0);
  const [data, setData] =
    useState<SuggestMonthlyCloseValuationsResponseDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const runSuggest = useCallback(async () => {
    const requestId = requestSeqRef.current + 1;
    requestSeqRef.current = requestId;
    setIsLoading(true);
    setErrorMessage(null);
    setData(null);
    setSelectedIds(new Set());

    try {
      const response = await mutateAsyncRef.current({ yearMonth });
      if (requestSeqRef.current !== requestId) {
        return;
      }
      setData(response);
      setSelectedIds(
        new Set(response.suggestions.map((item) => item.vehicleId)),
      );
    } catch (err) {
      if (requestSeqRef.current === requestId) {
        setErrorMessage(resolveSuggestError(err));
      }
    } finally {
      if (requestSeqRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [yearMonth]);

  useEffect(() => {
    if (open) {
      void runSuggest();
    } else {
      requestSeqRef.current += 1;
    }
  }, [open, runSuggest]);

  const toggleVehicle = useCallback((vehicleId: string) => {
    setSelectedIds((prev) => toggleSetValue(prev, vehicleId));
  }, []);

  const selectedSuggestions = useMemo<
    readonly SuggestedMonthlyCloseValuationDto[]
  >(
    () =>
      data === null
        ? []
        : data.suggestions.filter((item) => selectedIds.has(item.vehicleId)),
    [data, selectedIds],
  );

  return {
    data,
    isLoading,
    errorMessage,
    retry: () => {
      void runSuggest();
    },
    selectedIds,
    selectedSuggestions,
    selectedCount: selectedSuggestions.length,
    toggleVehicle,
  };
}
