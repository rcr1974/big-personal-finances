import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type BucketsOverviewResponseDto,
  BucketsOverviewResponseSchema,
  type BulkAssignBucketsInput,
  type BulkAssignBucketsResponseDto,
  BulkAssignBucketsResponseSchema,
  type UpdateBucketTargetsInput,
  type UpdateBucketTargetsResponseDto,
  UpdateBucketTargetsResponseSchema,
} from "@/shared/contracts/buckets.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { apiFetch } from "@/ui/api/http-client";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

export const bucketsKeys = {
  all: ["buckets"] as const,
  overview: () => ["buckets", "overview"] as const,
};

async function invalidateBucketQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: bucketsKeys.all }),
    queryClient.invalidateQueries({ queryKey: accountsKeys.all }),
    queryClient.invalidateQueries({ queryKey: vehiclesKeys.all }),
    queryClient.invalidateQueries({ queryKey: portfolioKeys.all }),
  ]);
}

export function useBucketsOverview() {
  return useQuery<BucketsOverviewResponseDto>({
    queryKey: bucketsKeys.overview(),
    queryFn: () => apiFetch("/api/buckets", BucketsOverviewResponseSchema),
  });
}

export function useUpdateBucketTargets() {
  const queryClient = useQueryClient();

  return useMutation<
    UpdateBucketTargetsResponseDto,
    Error,
    UpdateBucketTargetsInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/buckets/targets", UpdateBucketTargetsResponseSchema, {
        method: "PUT",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateBucketQueries(queryClient);
    },
  });
}

export function useBulkAssignBuckets() {
  const queryClient = useQueryClient();

  return useMutation<
    BulkAssignBucketsResponseDto,
    Error,
    BulkAssignBucketsInput
  >({
    mutationFn: (input) =>
      apiFetch("/api/buckets/assignments", BulkAssignBucketsResponseSchema, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await invalidateBucketQueries(queryClient);
    },
  });
}
