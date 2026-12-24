import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ChartRange,
  type GetMonthlyFlowsHistoryResponseDto,
  GetMonthlyFlowsHistoryResponseSchema,
  type GetMonthlyFlowsResponseDto,
  GetMonthlyFlowsResponseSchema,
  type UpsertMonthlyFlowInput,
  type UpsertMonthlyFlowResponseDto,
  UpsertMonthlyFlowResponseSchema,
} from "@/shared/contracts/monthly-flows.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";

const BUCKETS_QUERY_ROOT = ["buckets"] as const;

export const monthlyFlowsKeys = {
  all: ["monthly-flows"] as const,
  byMonth: (ym: string) => ["monthly-flows", ym] as const,
  history: (range: ChartRange) => ["monthly-flows", "history", range] as const,
};

export function useMonthlyFlows(yearMonth: string) {
  return useQuery<GetMonthlyFlowsResponseDto>({
    queryKey: monthlyFlowsKeys.byMonth(yearMonth),
    queryFn: () =>
      apiFetch(
        `/api/monthly-flows?yearMonth=${encodeURIComponent(yearMonth)}`,
        GetMonthlyFlowsResponseSchema,
      ),
  });
}

export function useMonthlyFlowsHistory(range: ChartRange = "1y") {
  return useQuery<GetMonthlyFlowsHistoryResponseDto>({
    queryKey: monthlyFlowsKeys.history(range),
    queryFn: () =>
      apiFetch(
        `/api/monthly-flows/history?range=${encodeURIComponent(range)}`,
        GetMonthlyFlowsHistoryResponseSchema,
      ),
  });
}

export interface UpsertMonthlyFlowMutationVariables {
  accountId: string;
  yearMonth: string;
  input: UpsertMonthlyFlowInput;
}

export function useUpsertMonthlyFlow() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertMonthlyFlowResponseDto,
    Error,
    UpsertMonthlyFlowMutationVariables
  >({
    mutationFn: ({ accountId, yearMonth, input }) =>
      apiFetch(
        `/api/monthly-flows/${encodeURIComponent(accountId)}/${encodeURIComponent(yearMonth)}`,
        UpsertMonthlyFlowResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: monthlyFlowsKeys.all }),
        queryClient.invalidateQueries({ queryKey: accountsKeys.all }),
        queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
        queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
      ]);
    },
  });
}
