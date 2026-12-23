import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import type {
  InstrumentType,
  WatchlistPortfolioFilter,
} from "@/shared/contracts/enums.contract";
import {
  type UpsertAnnualReturnsByYearInput,
  type UpsertAnnualReturnsByYearResponseDto,
  UpsertAnnualReturnsByYearResponseSchema,
  type UpsertAnnualReturnsInput,
  type UpsertAnnualReturnsResponseDto,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  type CreateWatchlistInstrumentInput,
  type ListWatchlistInstrumentsResponseDto,
  ListWatchlistInstrumentsResponseSchema,
  type UpdateWatchlistInstrumentInput,
  type WatchlistComparisonResponseDto,
  WatchlistComparisonResponseSchema,
  type WatchlistInstrumentDto,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";
import { apiFetch } from "@/ui/api/http-client";

export interface WatchlistComparisonQueryParams {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
  readonly type?: InstrumentType | undefined;
  readonly tag?: string | undefined;
  readonly portfolioFilter?: WatchlistPortfolioFilter | undefined;
}

export const watchlistKeys = {
  all: ["watchlist"] as const,
  list: () => ["watchlist", "list"] as const,
  comparison: (query: WatchlistComparisonQueryParams) =>
    ["watchlist", "comparison", query] as const,
};

function buildWatchlistComparisonUrl(
  query: WatchlistComparisonQueryParams,
): string {
  const params = new URLSearchParams();

  if (query.fromYear !== undefined) {
    params.set("fromYear", String(query.fromYear));
  }
  if (query.toYear !== undefined) {
    params.set("toYear", String(query.toYear));
  }
  if (query.onlyCommonYears !== undefined) {
    params.set("onlyCommonYears", query.onlyCommonYears ? "true" : "false");
  }
  if (query.type !== undefined) {
    params.set("type", query.type);
  }
  if (query.tag !== undefined && query.tag.trim().length > 0) {
    params.set("tag", query.tag.trim());
  }
  if (query.portfolioFilter !== undefined) {
    params.set("portfolioFilter", query.portfolioFilter);
  }

  const qs = params.toString();
  return qs.length > 0
    ? `/api/watchlist/comparison?${qs}`
    : "/api/watchlist/comparison";
}

async function invalidateWatchlistQueries(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: watchlistKeys.all });
}

export interface UseWatchlistQueryOptions {
  readonly enabled?: boolean;
}

export function useWatchlistInstruments(options?: UseWatchlistQueryOptions) {
  return useQuery<ListWatchlistInstrumentsResponseDto>({
    queryKey: watchlistKeys.list(),
    queryFn: () =>
      apiFetch("/api/watchlist", ListWatchlistInstrumentsResponseSchema),
    enabled: options?.enabled ?? true,
  });
}

export interface UseWatchlistComparisonOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export function useWatchlistComparison(
  query: WatchlistComparisonQueryParams,
  options?: UseWatchlistComparisonOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  return useQuery<WatchlistComparisonResponseDto>({
    queryKey: watchlistKeys.comparison(query),
    queryFn: () =>
      apiFetch(
        buildWatchlistComparisonUrl(query),
        WatchlistComparisonResponseSchema,
      ),
    enabled: options?.enabled ?? true,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useCreateWatchlistInstrument() {
  const queryClient = useQueryClient();

  return useMutation<
    WatchlistInstrumentDto,
    Error,
    CreateWatchlistInstrumentInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/watchlist", WatchlistInstrumentDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export interface UpdateWatchlistInstrumentVariables {
  readonly id: string;
  readonly input: UpdateWatchlistInstrumentInput;
}

export function useUpdateWatchlistInstrument() {
  const queryClient = useQueryClient();

  return useMutation<
    WatchlistInstrumentDto,
    Error,
    UpdateWatchlistInstrumentVariables
  >({
    mutationFn: ({ id, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(id)}`,
        WatchlistInstrumentDtoSchema,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export function useDeleteWatchlistInstrument() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/watchlist/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export interface UpsertWatchlistAnnualReturnsVariables {
  readonly instrumentId: string;
  readonly input: UpsertAnnualReturnsInput;
}

export function useUpsertWatchlistAnnualReturns() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertAnnualReturnsResponseDto,
    Error,
    UpsertWatchlistAnnualReturnsVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/annual-returns`,
        UpsertAnnualReturnsResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export function useUpsertWatchlistAnnualReturnsByYear() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertAnnualReturnsByYearResponseDto,
    Error,
    UpsertAnnualReturnsByYearInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/watchlist/annual-returns/by-year",
        UpsertAnnualReturnsByYearResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export interface DeleteWatchlistAnnualReturnVariables {
  readonly instrumentId: string;
  readonly year: number;
}

export function useDeleteWatchlistAnnualReturn() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteWatchlistAnnualReturnVariables>({
    mutationFn: ({ instrumentId, year }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/annual-returns/${encodeURIComponent(String(year))}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}
