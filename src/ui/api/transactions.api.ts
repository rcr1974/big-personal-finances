import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type ListTransactionsQuery,
  type ListTransactionsResponseDto,
  ListTransactionsResponseSchema,
  type RecordTransactionInput,
  type TransactionDto,
  TransactionDtoSchema,
  type UpdateTransactionInput,
} from "@/shared/contracts/transactions.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";
import { monthlyCloseKeys } from "@/ui/api/monthly-close.api";
import { monthlyFlowsKeys } from "@/ui/api/monthly-flows.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

export const transactionsKeys = {
  all: ["transactions"] as const,
  list: (filters: ListTransactionsQuery) => ["transactions", filters] as const,
};

function buildTransactionsListUrl(filters: ListTransactionsQuery): string {
  const params = new URLSearchParams();

  if (filters.fromDate !== undefined && filters.fromDate.length > 0) {
    params.set("fromDate", filters.fromDate);
  }
  if (filters.toDate !== undefined && filters.toDate.length > 0) {
    params.set("toDate", filters.toDate);
  }
  if (filters.type !== undefined) {
    params.set("type", filters.type);
  }
  if (filters.accountId !== undefined && filters.accountId.length > 0) {
    params.set("accountId", filters.accountId);
  }
  if (filters.vehicleId !== undefined && filters.vehicleId.length > 0) {
    params.set("vehicleId", filters.vehicleId);
  }

  const queryString = params.toString();
  return queryString.length > 0
    ? `/api/transactions?${queryString}`
    : "/api/transactions";
}

const BUCKETS_QUERY_ROOT = ["buckets"] as const;

async function invalidateCapitalQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: transactionsKeys.all }),
    queryClient.invalidateQueries({ queryKey: accountsKeys.all }),
    queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
    queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
    queryClient.invalidateQueries({ queryKey: monthlyFlowsKeys.all }),
    queryClient.invalidateQueries({ queryKey: monthlyCloseKeys.all }),
    queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
    queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
  ]);
}

export function useTransactions(filters: ListTransactionsQuery = {}) {
  return useQuery<ListTransactionsResponseDto>({
    queryKey: transactionsKeys.list(filters),
    queryFn: () =>
      apiFetch(
        buildTransactionsListUrl(filters),
        ListTransactionsResponseSchema,
      ),
  });
}

export function useRecordTransaction() {
  const queryClient = useQueryClient();

  return useMutation<TransactionDto, Error, RecordTransactionInput>({
    mutationFn: (input) =>
      apiFetch("/api/transactions", TransactionDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateCapitalQueries(queryClient);
    },
  });
}

export interface UpdateTransactionMutationVariables {
  id: string;
  input: UpdateTransactionInput;
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();

  return useMutation<TransactionDto, Error, UpdateTransactionMutationVariables>(
    {
      mutationFn: ({ id, input }) =>
        apiFetch(
          `/api/transactions/${encodeURIComponent(id)}`,
          TransactionDtoSchema,
          {
            method: "PATCH",
            body: JSON.stringify(input),
          },
        ),
      onSuccess: async () => {
        await invalidateCapitalQueries(queryClient);
      },
    },
  );
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/transactions/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await invalidateCapitalQueries(queryClient);
    },
  });
}
