import { useMutation, useQuery } from "@tanstack/react-query";
import {
  HealthResponseSchema,
  type HealthResponseDto,
} from "@/shared/contracts/health.contract";
import {
  ShutdownResponseSchema,
  type ShutdownResponseDto,
} from "@/shared/contracts/shutdown.contract";
import { apiFetch } from "@/ui/api/http-client";

export interface UseHealthOptions {
  enabled?: boolean;
}

export function useHealth(options: UseHealthOptions = {}) {
  return useQuery<HealthResponseDto>({
    queryKey: ["health"],
    queryFn: () => apiFetch("/api/health", HealthResponseSchema),
    retry: 1,
    staleTime: 30_000,
    enabled: options.enabled ?? true,
  });
}

export function useShutdown() {
  return useMutation<ShutdownResponseDto, Error, void>({
    mutationFn: () =>
      apiFetch("/api/shutdown", ShutdownResponseSchema, {
        method: "POST",
      }),
  });
}
