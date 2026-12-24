import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import {
  type GetPortfolioOverviewResponseDto,
  GetPortfolioOverviewResponseSchema,
  type GetVehicleDetailResponseDto,
  GetVehicleDetailResponseSchema,
  type PortfolioQuery,
  type UpsertValuationInput,
  type ValuationDto,
  ValuationDtoSchema,
} from "@/shared/contracts/portfolio.contract";
import { goalsKeys } from "@/ui/api/goals.api";
import { apiFetch } from "@/ui/api/http-client";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

const BUCKETS_QUERY_ROOT = ["buckets"] as const;

export const portfolioKeys = {
  all: ["portfolio"] as const,
  overview: (query: PortfolioQuery) =>
    ["portfolio", "overview", query] as const,
  detail: (id: string, range: ChartRange, asOfMonth?: string) =>
    ["portfolio", "detail", id, range, asOfMonth ?? null] as const,
};

function normalizePortfolioQuery(
  query: Partial<PortfolioQuery>,
): PortfolioQuery {
  return {
    ...(query.asOfMonth !== undefined ? { asOfMonth: query.asOfMonth } : {}),
    range: query.range ?? "1y",
    includeArchived: query.includeArchived ?? false,
  };
}

function buildPortfolioOverviewUrl(query: PortfolioQuery): string {
  const params = new URLSearchParams();

  if (query.asOfMonth !== undefined && query.asOfMonth.length > 0) {
    params.set("asOfMonth", query.asOfMonth);
  }
  params.set("range", query.range);
  params.set("includeArchived", query.includeArchived ? "true" : "false");

  return `/api/portfolio?${params.toString()}`;
}

function buildVehicleDetailUrl(
  id: string,
  range: ChartRange,
  asOfMonth?: string,
): string {
  const params = new URLSearchParams();
  params.set("range", range);
  if (asOfMonth !== undefined && asOfMonth.length > 0) {
    params.set("asOfMonth", asOfMonth);
  }
  return `/api/portfolio/${encodeURIComponent(id)}?${params.toString()}`;
}

export function usePortfolioOverview(query: Partial<PortfolioQuery> = {}) {
  const normalized = normalizePortfolioQuery(query);

  return useQuery<GetPortfolioOverviewResponseDto>({
    queryKey: portfolioKeys.overview(normalized),
    queryFn: () =>
      apiFetch(
        buildPortfolioOverviewUrl(normalized),
        GetPortfolioOverviewResponseSchema,
      ),
  });
}

export function useVehicleDetail(
  id: string | undefined,
  range: ChartRange = "1y",
  asOfMonth?: string,
) {
  const validId = id !== undefined && id.length > 0 ? id : "";

  return useQuery<GetVehicleDetailResponseDto>({
    queryKey: portfolioKeys.detail(validId, range, asOfMonth),
    queryFn: () =>
      apiFetch(
        buildVehicleDetailUrl(validId, range, asOfMonth),
        GetVehicleDetailResponseSchema,
      ),
    enabled: validId.length > 0,
  });
}

export interface UpsertValuationMutationVariables {
  vehicleId: string;
  yearMonth: string;
  input: UpsertValuationInput;
}

export function useUpsertValuation() {
  const queryClient = useQueryClient();

  return useMutation<ValuationDto, Error, UpsertValuationMutationVariables>({
    mutationFn: ({ vehicleId, yearMonth, input }) =>
      apiFetch(
        `/api/valuations/${encodeURIComponent(vehicleId)}/${encodeURIComponent(yearMonth)}`,
        ValuationDtoSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
        queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
        queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
        queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
      ]);
    },
  });
}

export interface DeleteValuationMutationVariables {
  vehicleId: string;
  yearMonth: string;
}

export function useDeleteValuation() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteValuationMutationVariables>({
    mutationFn: ({ vehicleId, yearMonth }) =>
      apiFetch(
        `/api/valuations/${encodeURIComponent(vehicleId)}/${encodeURIComponent(yearMonth)}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
        queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
        queryClient.invalidateQueries({ queryKey: goalsKeys.all }),
        queryClient.invalidateQueries({ queryKey: BUCKETS_QUERY_ROOT }),
      ]);
    },
  });
}
