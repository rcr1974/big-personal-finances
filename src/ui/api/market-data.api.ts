import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type ApplyYahooMonthlyBatchInput,
  type ApplyYahooMonthlyBatchResponseDto,
  ApplyYahooMonthlyBatchResponseSchema,
  type ApplyYahooRangeInput,
  type ApplyYahooRangeResponseDto,
  ApplyYahooRangeResponseSchema,
  type PreviewYahooMonthlyBatchInput,
  type PreviewYahooMonthlyBatchResponseDto,
  PreviewYahooMonthlyBatchResponseSchema,
  type PreviewYahooRangeInput,
  type PreviewYahooRangeResponseDto,
  PreviewYahooRangeResponseSchema,
  type SearchYahooSymbolsResponseDto,
  SearchYahooSymbolsResponseSchema,
} from "@/shared/contracts/market-data.contract";
import {
  type PreviewWatchlistYahooProfileInput,
  type PreviewWatchlistYahooProfileResponseDto,
  PreviewWatchlistYahooProfileResponseSchema,
} from "@/shared/contracts/profile-enrichment.contract";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

async function invalidateMarketDataConsumers(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: instrumentsKeys.all }),
    queryClient.invalidateQueries({ queryKey: watchlistKeys.all }),
  ]);
}

export function usePreviewYahooRange() {
  return useMutation<
    PreviewYahooRangeResponseDto,
    Error,
    PreviewYahooRangeInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/range/preview",
        PreviewYahooRangeResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}

export function useApplyYahooRange() {
  const queryClient = useQueryClient();

  return useMutation<
    ApplyYahooRangeResponseDto,
    Error,
    ApplyYahooRangeInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/range/apply",
        ApplyYahooRangeResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateMarketDataConsumers(queryClient);
    },
  });
}

export function usePreviewYahooMonthlyBatch() {
  return useMutation<
    PreviewYahooMonthlyBatchResponseDto,
    Error,
    PreviewYahooMonthlyBatchInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/monthly-batch/preview",
        PreviewYahooMonthlyBatchResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}

export function useApplyYahooMonthlyBatch() {
  const queryClient = useQueryClient();

  return useMutation<
    ApplyYahooMonthlyBatchResponseDto,
    Error,
    ApplyYahooMonthlyBatchInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/monthly-batch/apply",
        ApplyYahooMonthlyBatchResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateMarketDataConsumers(queryClient);
    },
  });
}

export function searchYahooSymbols(
  query: string,
): Promise<SearchYahooSymbolsResponseDto> {
  const params = new URLSearchParams({ q: query.trim() });
  return apiFetch(
    `/api/market-data/yahoo/search?${params.toString()}`,
    SearchYahooSymbolsResponseSchema,
  );
}

export function useSearchYahooSymbols() {
  return useMutation<SearchYahooSymbolsResponseDto, Error, string>({
    mutationFn: (query) => searchYahooSymbols(query),
  });
}

export function usePreviewWatchlistYahooProfile() {
  return useMutation<
    PreviewWatchlistYahooProfileResponseDto,
    Error,
    PreviewWatchlistYahooProfileInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/market-data/yahoo/profile/preview",
        PreviewWatchlistYahooProfileResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}
