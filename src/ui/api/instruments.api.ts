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
  type InstrumentComparisonResponseDto,
  InstrumentComparisonResponseSchema,
  type ListAnalysisInstrumentsResponseDto,
  ListAnalysisInstrumentsResponseSchema,
  type UpdateAnalysisInstrumentInput,
  type UpsertAnnualReturnsByYearInput,
  type UpsertAnnualReturnsByYearResponseDto,
  UpsertAnnualReturnsByYearResponseSchema,
  type UpsertAnnualReturnsInput,
  type UpsertAnnualReturnsResponseDto,
  UpsertAnnualReturnsResponseSchema,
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
