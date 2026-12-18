import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  type AccountDto,
  AccountDtoSchema,
  type CreateAccountInput,
  type ListAccountsResponseDto,
  ListAccountsResponseSchema,
  type UpdateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { apiFetch } from "@/ui/api/http-client";

export const accountsKeys = {
  all: ["accounts"] as const,
  list: (includeArchived: boolean) =>
    ["accounts", { includeArchived }] as const,
};

export function useAccounts(includeArchived: boolean) {
  return useQuery<ListAccountsResponseDto>({
    queryKey: accountsKeys.list(includeArchived),
    queryFn: () =>
      apiFetch(
        `/api/accounts?includeArchived=${includeArchived ? "true" : "false"}`,
        ListAccountsResponseSchema,
      ),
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
      await queryClient.invalidateQueries({ queryKey: accountsKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: accountsKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: accountsKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: accountsKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: accountsKeys.all });
    },
  });
}
