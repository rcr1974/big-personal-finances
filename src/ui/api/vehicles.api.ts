import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type CreateVehicleInput,
  type ListVehiclesQuery,
  type ListVehiclesResponseDto,
  ListVehiclesResponseSchema,
  type UpdateVehicleInput,
  type VehicleDto,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";

export const vehiclesKeys = {
  all: ["vehicles"] as const,
  list: (filters: ListVehiclesQuery) => ["vehicles", filters] as const,
};

function buildVehiclesListUrl(filters: ListVehiclesQuery): string {
  const params = new URLSearchParams();

  if (filters.search !== undefined && filters.search.trim().length > 0) {
    params.set("search", filters.search.trim());
  }
  if (filters.type !== undefined) {
    params.set("type", filters.type);
  }
  if (
    filters.institution !== undefined &&
    filters.institution.trim().length > 0
  ) {
    params.set("institution", filters.institution.trim());
  }
  params.set("includeArchived", filters.includeArchived ? "true" : "false");

  return `/api/vehicles?${params.toString()}`;
}

const PORTFOLIO_QUERY_ROOT = ["portfolio"] as const;
const INSTRUMENTS_QUERY_ROOT = ["instruments"] as const;
const WATCHLIST_QUERY_ROOT = ["watchlist"] as const;
const BUCKETS_QUERY_ROOT = ["buckets"] as const;

async function invalidateVehicleQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
    queryClient.invalidateQueries({ queryKey: PORTFOLIO_QUERY_ROOT }),
    queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
    queryClient.invalidateQueries({ queryKey: INSTRUMENTS_QUERY_ROOT }),
    queryClient.invalidateQueries({ queryKey: WATCHLIST_QUERY_ROOT }),
    queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
  ]);
}

export interface UseVehiclesOptions {
  readonly enabled?: boolean;
}

export function useVehicles(
  filters: ListVehiclesQuery,
  options?: UseVehiclesOptions,
) {
  return useQuery<ListVehiclesResponseDto>({
    queryKey: vehiclesKeys.list(filters),
    queryFn: () =>
      apiFetch(buildVehiclesListUrl(filters), ListVehiclesResponseSchema),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateVehicle() {
  const queryClient = useQueryClient();

  return useMutation<VehicleDto, Error, CreateVehicleInput>({
    mutationFn: (input) =>
      apiFetch("/api/vehicles", VehicleDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateVehicleQueries(queryClient);
    },
  });
}

export interface UpdateVehicleMutationVariables {
  id: string;
  input: UpdateVehicleInput;
}

export function useUpdateVehicle() {
  const queryClient = useQueryClient();

  return useMutation<VehicleDto, Error, UpdateVehicleMutationVariables>({
    mutationFn: ({ id, input }) =>
      apiFetch(`/api/vehicles/${encodeURIComponent(id)}`, VehicleDtoSchema, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateVehicleQueries(queryClient);
    },
  });
}

export function useArchiveVehicle() {
  const queryClient = useQueryClient();

  return useMutation<VehicleDto, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/vehicles/${encodeURIComponent(id)}/archive`,
        VehicleDtoSchema,
        { method: "POST" },
      ),
    onSuccess: async () => {
      await invalidateVehicleQueries(queryClient);
    },
  });
}

export function useUnarchiveVehicle() {
  const queryClient = useQueryClient();

  return useMutation<VehicleDto, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/vehicles/${encodeURIComponent(id)}/unarchive`,
        VehicleDtoSchema,
        { method: "POST" },
      ),
    onSuccess: async () => {
      await invalidateVehicleQueries(queryClient);
    },
  });
}

export function useDeleteVehicle() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/vehicles/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await invalidateVehicleQueries(queryClient);
    },
  });
}
