import { useState } from "react";
import {
  type SearchYahooSymbolsResponseDto,
  YahooSearchQuerySchema,
} from "@/shared/contracts/market-data.contract";
import { useSearchYahooSymbols } from "@/ui/api/market-data.api";

export function resolveSuggestedYahooQuery(
  isin?: string | null,
  name?: string | null,
): string {
  const trimmedIsin = isin?.trim() ?? "";
  if (trimmedIsin.length > 0) {
    return trimmedIsin;
  }
  const trimmedName = name?.trim() ?? "";
  return trimmedName;
}

export interface UseYahooTickerSearchParams {
  readonly isin?: string | null | undefined;
  readonly name?: string | null | undefined;
  readonly onSelectTicker: (symbol: string) => void;
  readonly onClose: () => void;
}

export function useYahooTickerSearch({
  isin,
  name,
  onSelectTicker,
  onClose,
}: UseYahooTickerSearchParams) {
  const [query, setQuery] = useState<string>(() =>
    resolveSuggestedYahooQuery(isin, name),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchYahooSymbolsResponseDto | null>(
    null,
  );
  const [hasSearched, setHasSearched] = useState(false);

  const searchMutation = useSearchYahooSymbols();

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    if (validationError !== null) {
      setValidationError(null);
    }
    if (apiError !== null) {
      setApiError(null);
    }
  }

  async function handleSubmitSearch() {
    const parsed = YahooSearchQuerySchema.safeParse({ q: query });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? "Consulta de búsqueda no válida",
      );
      return;
    }

    setValidationError(null);
    setApiError(null);
    setHasSearched(true);

    try {
      const response = await searchMutation.mutateAsync(parsed.data.q);
      setResult(response);
    } catch (err) {
      setResult(null);
      setApiError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar Yahoo Finance.",
      );
    }
  }

  function handleSelectCandidate(symbol: string) {
    onSelectTicker(symbol);
    onClose();
  }

  return {
    query,
    validationError,
    apiError,
    result,
    hasSearched,
    isPending: searchMutation.isPending,
    handleQueryChange,
    handleSubmitSearch,
    handleSelectCandidate,
  };
}
