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
  type CsvImportApplyInput,
  type CsvImportApplyResponseDto,
  CsvImportApplyResponseSchema,
  type CsvImportPreviewInput,
  type CsvImportPreviewResponseDto,
  CsvImportPreviewResponseSchema,
  type UpsertAnnualReturnsByYearInput,
  type UpsertAnnualReturnsByYearResponseDto,
  UpsertAnnualReturnsByYearResponseSchema,
  type UpsertAnnualReturnsInput,
  type UpsertAnnualReturnsResponseDto,
  UpsertAnnualReturnsResponseSchema,
  type UpsertMonthlyReturnsInput,
  type UpsertMonthlyReturnsResponseDto,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  type CopyWatchlistToAnalysisInput,
  type CopyWatchlistToAnalysisResponseDto,
  CopyWatchlistToAnalysisResponseSchema,
  type CreateWatchlistInstrumentInput,
  type ListWatchlistInstrumentsResponseDto,
  ListWatchlistInstrumentsResponseSchema,
  type UpdateWatchlistInstrumentInput,
  type WatchlistComparisonResponseDto,
  WatchlistComparisonResponseSchema,
  type WatchlistDetailResponseDto,
  WatchlistDetailResponseSchema,
  type WatchlistInstrumentDto,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";
import { apiFetch } from "@/ui/api/http-client";
import { instrumentsKeys } from "@/ui/api/instruments.api";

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
  detail: (id: string, year?: number) =>
    ["watchlist", "detail", id, year ?? null] as const,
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

function buildWatchlistDetailUrl(id: string, year?: number): string {
  const base = `/api/watchlist/${encodeURIComponent(id)}/detail`;
  if (year === undefined) {
    return base;
  }
  const params = new URLSearchParams();
  params.set("year", String(year));
  return `${base}?${params.toString()}`;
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

export interface UseWatchlistDetailOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export function useWatchlistDetail(
  id: string | undefined,
  year?: number,
  options?: UseWatchlistDetailOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  const resolvedId = id ?? "";
  return useQuery<WatchlistDetailResponseDto>({
    queryKey: watchlistKeys.detail(resolvedId, year),
    queryFn: () =>
      apiFetch(
        buildWatchlistDetailUrl(resolvedId, year),
        WatchlistDetailResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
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

export interface UpsertWatchlistMonthlyReturnsVariables {
  readonly instrumentId: string;
  readonly input: UpsertMonthlyReturnsInput;
}

export function useUpsertWatchlistMonthlyReturns() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertMonthlyReturnsResponseDto,
    Error,
    UpsertWatchlistMonthlyReturnsVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/monthly-returns`,
        UpsertMonthlyReturnsResponseSchema,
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

export interface DeleteWatchlistMonthlyReturnVariables {
  readonly instrumentId: string;
  readonly yearMonth: string;
}

export function useDeleteWatchlistMonthlyReturn() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteWatchlistMonthlyReturnVariables>({
    mutationFn: ({ instrumentId, yearMonth }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/monthly-returns/${encodeURIComponent(yearMonth)}`,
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

export interface PreviewWatchlistCsvVariables {
  readonly instrumentId: string;
  readonly input: CsvImportPreviewInput;
}

export function usePreviewWatchlistCsvImport() {
  return useMutation<
    CsvImportPreviewResponseDto,
    Error,
    PreviewWatchlistCsvVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/import-csv/preview`,
        CsvImportPreviewResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}

export interface ImportWatchlistCsvVariables {
  readonly instrumentId: string;
  readonly input: CsvImportApplyInput;
}

export function useImportWatchlistCsv() {
  const queryClient = useQueryClient();

  return useMutation<
    CsvImportApplyResponseDto,
    Error,
    ImportWatchlistCsvVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/import-csv/apply`,
        CsvImportApplyResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateWatchlistQueries(queryClient);
    },
  });
}

export interface CopyWatchlistToAnalysisVariables {
  readonly instrumentId: string;
  readonly input: CopyWatchlistToAnalysisInput;
}

export function useCopyWatchlistToAnalysis() {
  const queryClient = useQueryClient();

  return useMutation<
    CopyWatchlistToAnalysisResponseDto,
    Error,
    CopyWatchlistToAnalysisVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/watchlist/${encodeURIComponent(instrumentId)}/copy-to-analysis`,
        CopyWatchlistToAnalysisResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        invalidateWatchlistQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: instrumentsKeys.all }),
      ]);
    },
  });
}
