import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type CatalogOptionDto,
  CatalogOptionDtoSchema,
  type CreateCatalogOptionInput,
  type DeleteCatalogOptionResponseDto,
  DeleteCatalogOptionResponseSchema,
  type ListCatalogOptionsResponseDto,
  ListCatalogOptionsResponseSchema,
  type UpdateCatalogOptionInput,
} from "@/shared/contracts/catalog-options.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { bucketsKeys } from "@/ui/api/buckets.api";
import { dashboardKeys } from "@/ui/api/dashboard.api";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { reportsKeys } from "@/ui/api/reports.api";
import { stressTestKeys } from "@/ui/api/stress-test.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

export const catalogOptionKeys = {
  all: ["settings", "catalog-options"] as const,
};

const CATALOG_CONSUMER_QUERY_KEYS = [
  catalogOptionKeys.all,
  accountsKeys.all,
  vehiclesKeys.all,
  portfolioKeys.all,
  dashboardKeys.all,
  goalsKeys.all,
  bucketsKeys.all,
  instrumentsKeys.all,
  watchlistKeys.all,
  stressTestKeys.all,
  reportsKeys.all,
] as const;

async function invalidateCatalogConsumers(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    CATALOG_CONSUMER_QUERY_KEYS.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

export function useCatalogOptions(options?: { readonly enabled?: boolean }) {
  return useQuery<ListCatalogOptionsResponseDto>({
    queryKey: catalogOptionKeys.all,
    queryFn: () =>
      apiFetch("/api/settings/catalog-options", ListCatalogOptionsResponseSchema),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateCatalogOption() {
  const queryClient = useQueryClient();

  return useMutation<CatalogOptionDto, Error, CreateCatalogOptionInput>({
    mutationFn: (input) =>
      apiFetch("/api/settings/catalog-options", CatalogOptionDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateCatalogConsumers(queryClient);
    },
  });
}

export interface UpdateCatalogOptionMutationVariables {
  readonly id: string;
  readonly input: UpdateCatalogOptionInput;
}

export function useUpdateCatalogOption() {
  const queryClient = useQueryClient();

  return useMutation<
    CatalogOptionDto,
    Error,
    UpdateCatalogOptionMutationVariables
  >({
    mutationFn: ({ id, input }) =>
      apiFetch(
        `/api/settings/catalog-options/${encodeURIComponent(id)}`,
        CatalogOptionDtoSchema,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateCatalogConsumers(queryClient);
    },
  });
}

export function useDeleteCatalogOption() {
  const queryClient = useQueryClient();

  return useMutation<DeleteCatalogOptionResponseDto, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/settings/catalog-options/${encodeURIComponent(id)}`,
        DeleteCatalogOptionResponseSchema,
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await invalidateCatalogConsumers(queryClient);
    },
  });
}
