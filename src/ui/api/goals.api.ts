import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  type CreateGoalInput,
  type GetAnnualGoalsResponseDto,
  GetAnnualGoalsResponseSchema,
  type GoalDto,
  GoalDtoSchema,
  type UpdateGoalInput,
} from "@/shared/contracts/goals.contract";
import { apiFetch } from "@/ui/api/http-client";

export const goalsKeys = {
  all: ["goals"] as const,
  byYear: (year: number) => ["goals", year] as const,
};

export function useAnnualGoals(year: number) {
  return useQuery<GetAnnualGoalsResponseDto>({
    queryKey: goalsKeys.byYear(year),
    queryFn: () =>
      apiFetch(
        `/api/goals?year=${encodeURIComponent(String(year))}`,
        GetAnnualGoalsResponseSchema,
      ),
  });
}

export function useCreateGoal() {
  const queryClient = useQueryClient();

  return useMutation<GoalDto, Error, CreateGoalInput>({
    mutationFn: (input) =>
      apiFetch("/api/goals", GoalDtoSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: goalsKeys.all });
    },
  });
}

export interface UpdateGoalMutationVariables {
  id: string;
  input: UpdateGoalInput;
}

export function useUpdateGoal() {
  const queryClient = useQueryClient();

  return useMutation<GoalDto, Error, UpdateGoalMutationVariables>({
    mutationFn: ({ id, input }) =>
      apiFetch(`/api/goals/${encodeURIComponent(id)}`, GoalDtoSchema, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: goalsKeys.all });
    },
  });
}

export function useDeleteGoal() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiFetch(`/api/goals/${encodeURIComponent(id)}`, z.void(), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: goalsKeys.all });
    },
  });
}
