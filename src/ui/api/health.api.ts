import { useQuery } from "@tanstack/react-query";
import {
  HealthResponseSchema,
  type HealthResponseDto,
} from "@/shared/contracts/health.contract";
import { apiFetch } from "@/ui/api/http-client";

export function useHealth() {
  return useQuery<HealthResponseDto>({
    queryKey: ["health"],
    queryFn: () => apiFetch("/api/health", HealthResponseSchema),
    retry: 1,
    staleTime: 30_000,
  });
}
