import { useCallback } from "react";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type CloseEmptyMonthInput,
  type CloseEmptyMonthResponseDto,
  CloseEmptyMonthResponseSchema,
  type ExecuteMonthlyCloseResponseDto,
  ExecuteMonthlyCloseResponseSchema,
  type GetMonthlyCloseDraftResponseDto,
  GetMonthlyCloseDraftResponseSchema,
  type MonthlyClosePayloadInput,
  type PreviewMonthlyCloseResponseDto,
  PreviewMonthlyCloseResponseSchema,
  type SaveMonthlyCloseDraftResponseDto,
  SaveMonthlyCloseDraftResponseSchema,
  type SuggestMonthlyCloseValuationsInput,
  type SuggestMonthlyCloseValuationsResponseDto,
  SuggestMonthlyCloseValuationsResponseSchema,
} from "@/shared/contracts/monthly-close.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";
import { monthlyFlowsKeys } from "@/ui/api/monthly-flows.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

export const monthlyCloseKeys = {
  all: ["monthly-close"] as const,
  draft: (ym?: string) => ["monthly-close", "draft", ym ?? "auto"] as const,
};

function buildDraftUrl(yearMonth?: string): string {
  if (yearMonth !== undefined && yearMonth.length > 0) {
    return `/api/monthly-close/draft?yearMonth=${encodeURIComponent(yearMonth)}`;
  }
  return "/api/monthly-close/draft";
}

const BUCKETS_QUERY_ROOT = ["buckets"] as const;

async function invalidateMonthlyCloseQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: monthlyCloseKeys.all }),
    queryClient.invalidateQueries({ queryKey: monthlyFlowsKeys.all }),
    queryClient.invalidateQueries({ queryKey: accountsKeys.all }),
    queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
    queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
    queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
    queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
  ]);
}

export function useMonthlyCloseDraft(yearMonth?: string) {
  return useQuery<GetMonthlyCloseDraftResponseDto>({
    queryKey: monthlyCloseKeys.draft(yearMonth),
    queryFn: () =>
      apiFetch(buildDraftUrl(yearMonth), GetMonthlyCloseDraftResponseSchema),
  });
}

export function usePinMonthlyCloseDraftCache() {
  const queryClient = useQueryClient();

  return useCallback(
    (draft: GetMonthlyCloseDraftResponseDto) => {
      queryClient.setQueryData(monthlyCloseKeys.draft(draft.yearMonth), draft);
    },
    [queryClient],
  );
}

export function usePreviewMonthlyClose() {
  return useMutation<
    PreviewMonthlyCloseResponseDto,
    Error,
    MonthlyClosePayloadInput
  >({
    mutationFn: (payload) =>
      apiFetch("/api/monthly-close/preview", PreviewMonthlyCloseResponseSchema, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  });
}

export function useSaveMonthlyCloseDraft() {
  const queryClient = useQueryClient();

  return useMutation<
    SaveMonthlyCloseDraftResponseDto,
    Error,
    MonthlyClosePayloadInput
  >({
    mutationFn: (payload) =>
      apiFetch("/api/monthly-close/draft", SaveMonthlyCloseDraftResponseSchema, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await invalidateMonthlyCloseQueries(queryClient);
    },
  });
}

export function useExecuteMonthlyClose() {
  const queryClient = useQueryClient();

  return useMutation<
    ExecuteMonthlyCloseResponseDto,
    Error,
    MonthlyClosePayloadInput
  >({
    mutationFn: (payload) =>
      apiFetch(
        "/api/monthly-close/execute",
        ExecuteMonthlyCloseResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: async () => {
      await invalidateMonthlyCloseQueries(queryClient);
    },
  });
}

export function useCloseEmptyMonth() {
  const queryClient = useQueryClient();

  return useMutation<CloseEmptyMonthResponseDto, Error, CloseEmptyMonthInput>({
    mutationFn: (input) =>
      apiFetch(
        "/api/monthly-close/close-empty",
        CloseEmptyMonthResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateMonthlyCloseQueries(queryClient);
    },
  });
}

export function useSuggestMonthlyCloseValuations() {
  return useMutation<
    SuggestMonthlyCloseValuationsResponseDto,
    Error,
    SuggestMonthlyCloseValuationsInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/monthly-close/suggest-valuations",
        SuggestMonthlyCloseValuationsResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}
