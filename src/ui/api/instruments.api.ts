import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type AnalysisInstrumentDto,
  AnalysisInstrumentDtoSchema,
  type CreateAnalysisInstrumentInput,
  type CsvImportApplyInput,
  type CsvImportApplyResponseDto,
  CsvImportApplyResponseSchema,
  type CsvImportPreviewInput,
  type CsvImportPreviewResponseDto,
  CsvImportPreviewResponseSchema,
  type InstrumentComparisonResponseDto,
  InstrumentComparisonResponseSchema,
  type InstrumentDetailResponseDto,
  InstrumentDetailResponseSchema,
  type ListAnalysisInstrumentsResponseDto,
  ListAnalysisInstrumentsResponseSchema,
  type UpdateAnalysisInstrumentInput,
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
import { apiFetch } from "@/ui/api/http-client";

export interface InstrumentComparisonQueryParams {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
}

export const instrumentsKeys = {
  all: ["instruments"] as const,
  list: () => ["instruments", "list"] as const,
  comparison: (query: InstrumentComparisonQueryParams) =>
    ["instruments", "comparison", query] as const,
  detail: (id: string, year?: number) =>
    ["instruments", "detail", id, year ?? null] as const,
};

function buildComparisonUrl(query: InstrumentComparisonQueryParams): string {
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

  const qs = params.toString();
  return qs.length > 0
    ? `/api/instruments/comparison?${qs}`
    : "/api/instruments/comparison";
}

function buildDetailUrl(id: string, year?: number): string {
  const base = `/api/instruments/${encodeURIComponent(id)}/detail`;
  if (year === undefined) {
    return base;
  }
  const params = new URLSearchParams();
  params.set("year", String(year));
  return `${base}?${params.toString()}`;
}

async function invalidateInstrumentQueries(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: instrumentsKeys.all });
}

export interface UseAnalysisQueryOptions {
  readonly enabled?: boolean;
}

export function useAnalysisInstruments(options?: UseAnalysisQueryOptions) {
  return useQuery<ListAnalysisInstrumentsResponseDto>({
    queryKey: instrumentsKeys.list(),
    queryFn: () =>
      apiFetch("/api/instruments", ListAnalysisInstrumentsResponseSchema),
    enabled: options?.enabled ?? true,
  });
}

export interface UseInstrumentComparisonOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export function useInstrumentComparison(
  query: InstrumentComparisonQueryParams,
  options?: UseInstrumentComparisonOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  return useQuery<InstrumentComparisonResponseDto>({
    queryKey: instrumentsKeys.comparison(query),
    queryFn: () =>
      apiFetch(buildComparisonUrl(query), InstrumentComparisonResponseSchema),
    enabled: options?.enabled ?? true,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export interface UseInstrumentDetailOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export function useInstrumentDetail(
  id: string | undefined,
  year?: number,
  options?: UseInstrumentDetailOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  const resolvedId = id ?? "";
  return useQuery<InstrumentDetailResponseDto>({
    queryKey: instrumentsKeys.detail(resolvedId, year),
    queryFn: () =>
      apiFetch(
        buildDetailUrl(resolvedId, year),
        InstrumentDetailResponseSchema,
      ),
    enabled: (options?.enabled ?? true) && resolvedId.length > 0,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useCreateAnalysisInstrument() {
  const queryClient = useQueryClient();

  return useMutation<
    AnalysisInstrumentDto,
    Error,
    CreateAnalysisInstrumentInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/instruments", AnalysisInstrumentDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface UpdateAnalysisInstrumentVariables {
  readonly id: string;
  readonly input: UpdateAnalysisInstrumentInput;
}

export function useUpdateAnalysisInstrument() {
  const queryClient = useQueryClient();

  return useMutation<
    AnalysisInstrumentDto,
    Error,
    UpdateAnalysisInstrumentVariables
  >({
    mutationFn: ({ id, input }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(id)}`,
        AnalysisInstrumentDtoSchema,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export function useDeleteAnalysisInstrument() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/instruments/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface UpsertAnnualReturnsVariables {
  readonly instrumentId: string;
  readonly input: UpsertAnnualReturnsInput;
}

export function useUpsertAnnualReturns() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertAnnualReturnsResponseDto,
    Error,
    UpsertAnnualReturnsVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/annual-returns`,
        UpsertAnnualReturnsResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export function useUpsertAnnualReturnsByYear() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertAnnualReturnsByYearResponseDto,
    Error,
    UpsertAnnualReturnsByYearInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/instruments/annual-returns/by-year",
        UpsertAnnualReturnsByYearResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface DeleteAnnualReturnVariables {
  readonly instrumentId: string;
  readonly year: number;
}

export function useDeleteAnnualReturn() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteAnnualReturnVariables>({
    mutationFn: ({ instrumentId, year }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/annual-returns/${encodeURIComponent(String(year))}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface UpsertMonthlyReturnsVariables {
  readonly instrumentId: string;
  readonly input: UpsertMonthlyReturnsInput;
}

export function useUpsertMonthlyReturns() {
  const queryClient = useQueryClient();

  return useMutation<
    UpsertMonthlyReturnsResponseDto,
    Error,
    UpsertMonthlyReturnsVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/monthly-returns`,
        UpsertMonthlyReturnsResponseSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface DeleteMonthlyReturnVariables {
  readonly instrumentId: string;
  readonly yearMonth: string;
}

export function useDeleteMonthlyReturn() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteMonthlyReturnVariables>({
    mutationFn: ({ instrumentId, yearMonth }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/monthly-returns/${encodeURIComponent(yearMonth)}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}

export interface PreviewInstrumentCsvVariables {
  readonly instrumentId: string;
  readonly input: CsvImportPreviewInput;
}

export function usePreviewInstrumentCsvImport() {
  return useMutation<
    CsvImportPreviewResponseDto,
    Error,
    PreviewInstrumentCsvVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/import-csv/preview`,
        CsvImportPreviewResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}

export interface ImportInstrumentCsvVariables {
  readonly instrumentId: string;
  readonly input: CsvImportApplyInput;
}

export function useImportInstrumentCsv() {
  const queryClient = useQueryClient();

  return useMutation<
    CsvImportApplyResponseDto,
    Error,
    ImportInstrumentCsvVariables
  >({
    mutationFn: ({ instrumentId, input }) =>
      apiFetch(
        `/api/instruments/${encodeURIComponent(instrumentId)}/import-csv/apply`,
        CsvImportApplyResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await invalidateInstrumentQueries(queryClient);
    },
  });
}
