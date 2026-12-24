import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type AccountDto,
  AccountDtoSchema,
  type CreateAccountInput,
  type ListAccountsResponseDto,
  ListAccountsResponseSchema,
  type UpdateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";

export const accountsKeys = {
  all: ["accounts"] as const,
  list: (includeArchived: boolean) =>
    ["accounts", { includeArchived }] as const,
};

const BUCKETS_QUERY_ROOT = ["buckets"] as const;

async function invalidateAccountQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: accountsKeys.all }),
    queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
    queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
  ]);
}

export interface UseAccountsOptions {
  readonly enabled?: boolean;
}

export function useAccounts(
  includeArchived: boolean,
  options?: UseAccountsOptions,
) {
  return useQuery<ListAccountsResponseDto>({
    queryKey: accountsKeys.list(includeArchived),
    queryFn: () =>
      apiFetch(
        `/api/accounts?includeArchived=${includeArchived ? "true" : "false"}`,
        ListAccountsResponseSchema,
      ),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();

  return useMutation<AccountDto, Error, CreateAccountInput>({
    mutationFn: (input) =>
      apiFetch("/api/accounts", AccountDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateAccountQueries(queryClient);
    },
  });
}

export interface UpdateAccountMutationVariables {
  id: string;
  input: UpdateAccountInput;
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();

  return useMutation<AccountDto, Error, UpdateAccountMutationVariables>({
    mutationFn: ({ id, input }) =>
      apiFetch(`/api/accounts/${encodeURIComponent(id)}`, AccountDtoSchema, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateAccountQueries(queryClient);
    },
  });
}

export function useArchiveAccount() {
  const queryClient = useQueryClient();

  return useMutation<AccountDto, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/accounts/${encodeURIComponent(id)}/archive`,
        AccountDtoSchema,
        { method: "POST" },
      ),
    onSuccess: async () => {
      await invalidateAccountQueries(queryClient);
    },
  });
}

export function useUnarchiveAccount() {
  const queryClient = useQueryClient();

  return useMutation<AccountDto, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/accounts/${encodeURIComponent(id)}/unarchive`,
        AccountDtoSchema,
        { method: "POST" },
      ),
    onSuccess: async () => {
      await invalidateAccountQueries(queryClient);
    },
  });
}

export function useDeleteAccount() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/accounts/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await invalidateAccountQueries(queryClient);
    },
  });
}
