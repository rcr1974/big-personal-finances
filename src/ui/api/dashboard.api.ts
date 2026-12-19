import { useQuery } from "@tanstack/react-query";
import {
  type GetDashboardSnapshotResponseDto,
  GetDashboardSnapshotResponseSchema,
} from "@/shared/contracts/dashboard.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import { apiFetch } from "@/ui/api/http-client";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  snapshot: (range: ChartRange) => ["dashboard", range] as const,
};

function buildDashboardSnapshotUrl(range: ChartRange): string {
  const params = new URLSearchParams();
  params.set("range", range);
  return `/api/dashboard?${params.toString()}`;
}

export function useDashboardSnapshot(range: ChartRange = "1y") {
  return useQuery<GetDashboardSnapshotResponseDto>({
    queryKey: dashboardKeys.snapshot(range),
    queryFn: () =>
      apiFetch(
        buildDashboardSnapshotUrl(range),
        GetDashboardSnapshotResponseSchema,
      ),
    staleTime: 0,
  });
}
