import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type CreateCustomStressCrisisInput,
  type CustomStressCrisisDto,
  CustomStressCrisisDtoSchema,
  type EvaluateStressTestInput,
  type EvaluateStressTestResponseDto,
  EvaluateStressTestResponseSchema,
  type StressTestAssumptionDto,
  StressTestAssumptionDtoSchema,
  type UpdateCustomStressCrisisInput,
  type UpsertStressTestAssumptionInput,
} from "@/shared/contracts/stress-test.contract";
import { apiFetch } from "@/ui/api/http-client";

export interface UseStressTestEvaluateOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export const stressTestKeys = {
  all: ["stress-test"] as const,
  evaluate: (input: EvaluateStressTestInput) =>
    ["stress-test", "evaluate", input] as const,
};

function buildEvaluateRequestBody(
  input: EvaluateStressTestInput,
): EvaluateStressTestInput {
  const body: EvaluateStressTestInput = {};
  if (input.shockBps !== undefined) {
    body.shockBps = input.shockBps;
  }
  if (input.crisisId !== undefined && input.crisisId.trim().length > 0) {
    body.crisisId = input.crisisId.trim();
  }
  if (input.customMonthlyExpenseCents !== undefined) {
    body.customMonthlyExpenseCents = input.customMonthlyExpenseCents;
  }
  return body;
}

export function useStressTestEvaluate(
  input: EvaluateStressTestInput,
  options?: UseStressTestEvaluateOptions,
) {
  const normalizedInput = buildEvaluateRequestBody(input);
  const shouldKeepPrevious = options?.keepPrevious ?? true;

  return useQuery<EvaluateStressTestResponseDto>({
    queryKey: stressTestKeys.evaluate(normalizedInput),
    queryFn: () =>
      apiFetch("/api/stress-test/evaluate", EvaluateStressTestResponseSchema, {
        method: "POST",
        body: JSON.stringify(normalizedInput),
      }),
    enabled: options?.enabled ?? true,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export interface UpsertStressTestAssumptionVariables {
  readonly vehicleId: string;
  readonly input: UpsertStressTestAssumptionInput;
}

export function useUpsertStressTestAssumption() {
  const queryClient = useQueryClient();

  return useMutation<
    StressTestAssumptionDto,
    Error,
    UpsertStressTestAssumptionVariables
  >({
    mutationFn: ({ vehicleId, input }) =>
      apiFetch(
        `/api/stress-test/assumptions/${encodeURIComponent(vehicleId)}`,
        StressTestAssumptionDtoSchema,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stressTestKeys.all });
    },
  });
}

export function useDeleteStressTestAssumption() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (vehicleId) =>
      apiFetch(
        `/api/stress-test/assumptions/${encodeURIComponent(vehicleId)}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stressTestKeys.all });
    },
  });
}

export function useCreateCustomStressCrisis() {
  const queryClient = useQueryClient();

  return useMutation<
    CustomStressCrisisDto,
    Error,
    CreateCustomStressCrisisInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/stress-test/custom-crises", CustomStressCrisisDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stressTestKeys.all });
    },
  });
}

export interface UpdateCustomStressCrisisVariables {
  readonly id: string;
  readonly input: UpdateCustomStressCrisisInput;
}

export function useUpdateCustomStressCrisis() {
  const queryClient = useQueryClient();

  return useMutation<
    CustomStressCrisisDto,
    Error,
    UpdateCustomStressCrisisVariables
  >({
    mutationFn: ({ id, input }) =>
      apiFetch(
        `/api/stress-test/custom-crises/${encodeURIComponent(id)}`,
        CustomStressCrisisDtoSchema,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stressTestKeys.all });
    },
  });
}

export interface UseDeleteCustomStressCrisisOptions {
  readonly onBeforeInvalidate?: (deletedId: string) => void;
}

function isDeletedCrisisEvaluateQuery(
  queryKey: readonly unknown[],
  deletedId: string,
): boolean {
  if (queryKey[0] !== "stress-test" || queryKey[1] !== "evaluate") {
    return false;
  }
  const input = queryKey[2];
  return (
    typeof input === "object" &&
    input !== null &&
    "crisisId" in input &&
    input.crisisId === deletedId
  );
}

export function useDeleteCustomStressCrisis(
  options?: UseDeleteCustomStressCrisisOptions,
) {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/stress-test/custom-crises/${encodeURIComponent(id)}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async (_data, deletedId) => {
      options?.onBeforeInvalidate?.(deletedId);
      queryClient.removeQueries({
        queryKey: stressTestKeys.all,
        predicate: (query) =>
          isDeletedCrisisEvaluateQuery(query.queryKey, deletedId),
      });
      await queryClient.invalidateQueries({
        queryKey: stressTestKeys.all,
        predicate: (query) =>
          !isDeletedCrisisEvaluateQuery(query.queryKey, deletedId),
      });
    },
  });
}
