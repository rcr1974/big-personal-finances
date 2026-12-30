import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  type ConvertRetirementPensionInput,
  type ConvertRetirementPensionResponseDto,
  ConvertRetirementPensionResponseSchema,
  type CreateRetirementScenarioInput,
  type EvaluateRetirementInput,
  type EvaluateRetirementResponseDto,
  EvaluateRetirementResponseSchema,
  type GetRetirementDefaultsResponseDto,
  GetRetirementDefaultsResponseSchema,
  type ListRetirementScenariosResponseDto,
  ListRetirementScenariosResponseSchema,
  type RetirementScenarioDto,
  RetirementScenarioDtoSchema,
  type UpdateRetirementScenarioInput,
} from "@/shared/contracts/retirement.contract";
import { apiFetch } from "@/ui/api/http-client";

export const retirementKeys = {
  all: ["retirement"] as const,
  defaults: () => ["retirement", "defaults"] as const,
  scenarios: () => ["retirement", "scenarios"] as const,
  evaluate: (input: EvaluateRetirementInput | null) =>
    ["retirement", "evaluate", input] as const,
};

export interface UseRetirementEvaluateOptions {
  readonly enabled?: boolean;
  readonly keepPrevious?: boolean;
}

export interface UseRetirementQueryOptions {
  readonly enabled?: boolean;
}

export function useRetirementDefaults(options?: UseRetirementQueryOptions) {
  return useQuery<GetRetirementDefaultsResponseDto>({
    queryKey: retirementKeys.defaults(),
    queryFn: () =>
      apiFetch("/api/retirement/defaults", GetRetirementDefaultsResponseSchema),
    enabled: options?.enabled ?? true,
  });
}

export function useRetirementScenarios(options?: UseRetirementQueryOptions) {
  return useQuery<ListRetirementScenariosResponseDto>({
    queryKey: retirementKeys.scenarios(),
    queryFn: () =>
      apiFetch(
        "/api/retirement/scenarios",
        ListRetirementScenariosResponseSchema,
      ),
    enabled: options?.enabled ?? true,
  });
}

export function useRetirementEvaluate(
  input: EvaluateRetirementInput | null,
  options?: UseRetirementEvaluateOptions,
) {
  const shouldKeepPrevious = options?.keepPrevious ?? true;
  const isEnabled = input !== null && (options?.enabled ?? true);

  return useQuery<EvaluateRetirementResponseDto>({
    queryKey: retirementKeys.evaluate(input),
    queryFn: () => {
      if (input === null) {
        throw new Error("Entrada de evaluación no disponible.");
      }
      return apiFetch(
        "/api/retirement/evaluate",
        EvaluateRetirementResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      );
    },
    enabled: isEnabled,
    ...(shouldKeepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useCreateRetirementScenario() {
  const queryClient = useQueryClient();

  return useMutation<
    RetirementScenarioDto,
    Error,
    CreateRetirementScenarioInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/retirement/scenarios", RetirementScenarioDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: retirementKeys.scenarios(),
      });
    },
  });
}

export interface UpdateRetirementScenarioVariables {
  readonly id: string;
  readonly input: UpdateRetirementScenarioInput;
}

export function useUpdateRetirementScenario() {
  const queryClient = useQueryClient();

  return useMutation<
    RetirementScenarioDto,
    Error,
    UpdateRetirementScenarioVariables
  >({
    mutationFn: ({ id, input }) =>
      apiFetch(
        `/api/retirement/scenarios/${encodeURIComponent(id)}`,
        RetirementScenarioDtoSchema,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: retirementKeys.scenarios(),
      });
    },
  });
}

export function useDeleteRetirementScenario() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(
        `/api/retirement/scenarios/${encodeURIComponent(id)}`,
        z.void(),
        {
          method: "DELETE",
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: retirementKeys.scenarios(),
      });
    },
  });
}

export function useConvertRetirementPension() {
  return useMutation<
    ConvertRetirementPensionResponseDto,
    Error,
    ConvertRetirementPensionInput
  >({
    mutationFn: (input) =>
      apiFetch(
        "/api/retirement/convert-pension",
        ConvertRetirementPensionResponseSchema,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
  });
}
