import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BucketsOverviewResponseDto,
  BulkAssignBucketsResponseDto,
  UpdateBucketTargetsResponseDto,
} from "@/shared/contracts/buckets.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import {
  bucketsKeys,
  useBucketsOverview,
  useBulkAssignBuckets,
  useUpdateBucketTargets,
} from "@/ui/api/buckets.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const EMPTY_CELL = {
  gainLossCents: 0,
  returnBps: null,
  endingValueCents: 0,
  hasEstimatedValues: false,
};

const SAMPLE_OVERVIEW: BucketsOverviewResponseDto = {
  asOfMonth: "2026-12",
  hasData: true,
  hasCustomTargets: false,
  kpis: {
    totalPositiveAssetsCents: 1_000_000,
    activeAccountsCount: 1,
    activeVehiclesCount: 0,
    rebalanceRequiredCount: 4,
    maxAbsDeviationBucketKey: "safety_liquidity",
    maxAbsDeviationBps: 8500,
    weightedKidHundredths: 0,
    kidCoverageBps: 10000,
    unassignedAssetsCount: 0,
    unassignedValueCents: 0,
    missingKidAssetsCount: 0,
    ytdYear: 2026,
    ytdReturnBps: 0,
    ytdGainLossCents: 0,
  },
  buckets: [
    {
      bucketKey: "safety_liquidity",
      order: 1,
      label: "Cubo 1: Seguridad y liquidez",
      shortLabel: "Seguridad y liquidez",
      description: "Liquidez inmediata",
      actualValueCents: 1_000_000,
      actualBps: 10000,
      targetBps: 1500,
      toleranceBps: 500,
      deviationBps: 8500,
      targetValueCents: 150_000,
      suggestedAdjustmentCents: -850_000,
      status: "rebalance_required",
      weightedKidHundredths: 0,
      kidCoverageBps: 10000,
      assetsCount: 1,
      assets: [
        {
          assetKind: "account",
          id: "11111111-1111-4111-8111-111111111111",
          name: "Cuenta Nómina",
          institution: "ING",
          assetType: "checking",
          bucketKey: "safety_liquidity",
          kidRiskLevel: 0,
          valueCents: 1_000_000,
          shareBps: 10000,
          isEstimated: false,
        },
      ],
    },
    {
      bucketKey: "defensive_income",
      order: 2,
      label: "Cubo 2: Renta defensiva y generación de renta",
      shortLabel: "Renta defensiva",
      description: "Renta fija",
      actualValueCents: 0,
      actualBps: 0,
      targetBps: 3500,
      toleranceBps: 500,
      deviationBps: -3500,
      targetValueCents: 350_000,
      suggestedAdjustmentCents: 350_000,
      status: "rebalance_required",
      weightedKidHundredths: null,
      kidCoverageBps: 0,
      assetsCount: 0,
      assets: [],
    },
    {
      bucketKey: "liquid_growth",
      order: 3,
      label: "Cubo 3: Crecimiento líquido",
      shortLabel: "Crecimiento líquido",
      description: "Renta variable",
      actualValueCents: 0,
      actualBps: 0,
      targetBps: 4000,
      toleranceBps: 500,
      deviationBps: -4000,
      targetValueCents: 400_000,
      suggestedAdjustmentCents: 400_000,
      status: "rebalance_required",
      weightedKidHundredths: null,
      kidCoverageBps: 0,
      assetsCount: 0,
      assets: [],
    },
    {
      bucketKey: "alternatives_illiquid",
      order: 4,
      label: "Cubo 4: Alternativos e ilíquidos",
      shortLabel: "Alternativos e ilíquidos",
      description: "Alternativos",
      actualValueCents: 0,
      actualBps: 0,
      targetBps: 1000,
      toleranceBps: 500,
      deviationBps: -1000,
      targetValueCents: 100_000,
      suggestedAdjustmentCents: 100_000,
      status: "rebalance_required",
      weightedKidHundredths: null,
      kidCoverageBps: 0,
      assetsCount: 0,
      assets: [],
    },
  ],
  unassigned: {
    valueCents: 0,
    shareBps: 0,
    assetsCount: 0,
    assets: [],
  },
  allAssignableAssets: [
    {
      assetKind: "account",
      id: "11111111-1111-4111-8111-111111111111",
      name: "Cuenta Nómina",
      institution: "ING",
      assetType: "checking",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      valueCents: 1_000_000,
      shareBps: 10000,
      isEstimated: false,
    },
  ],
  annualPerformance: [
    {
      year: 2026,
      isYtd: true,
      asOfMonth: "2026-12",
      byBucket: {
        safety_liquidity: { ...EMPTY_CELL, endingValueCents: 1_000_000, returnBps: 0 },
        defensive_income: EMPTY_CELL,
        liquid_growth: EMPTY_CELL,
        alternatives_illiquid: EMPTY_CELL,
        unassigned: EMPTY_CELL,
      },
      total: { ...EMPTY_CELL, endingValueCents: 1_000_000, returnBps: 0 },
    },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("buckets.api", () => {
  it("useBucketsOverview consulta GET /api/buckets y valida el DTO", async () => {
    const fetchMock = vi.fn(async () => createJsonResponse(SAMPLE_OVERVIEW));
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { result } = renderHook(() => useBucketsOverview(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/buckets",
      expect.objectContaining({ credentials: "same-origin" }),
    );
    expect(result.current.data?.kpis.totalPositiveAssetsCents).toBe(1_000_000);
  });

  it("useUpdateBucketTargets envía PUT /api/buckets/targets e invalida buckets, accounts, vehicles y portfolio", async () => {
    const responseBody: UpdateBucketTargetsResponseDto = {
      targets: [
        {
          bucketKey: "safety_liquidity",
          targetBps: 2000,
          toleranceBps: 500,
          updatedAt: "2026-12-24T10:00:00.000Z",
        },
        {
          bucketKey: "defensive_income",
          targetBps: 3000,
          toleranceBps: 500,
          updatedAt: "2026-12-24T10:00:00.000Z",
        },
        {
          bucketKey: "liquid_growth",
          targetBps: 4000,
          toleranceBps: 500,
          updatedAt: "2026-12-24T10:00:00.000Z",
        },
        {
          bucketKey: "alternatives_illiquid",
          targetBps: 1000,
          toleranceBps: 500,
          updatedAt: "2026-12-24T10:00:00.000Z",
        },
      ],
    };

    const fetchMock = vi.fn(async () => createJsonResponse(responseBody));
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateBucketTargets(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        targets: [
          { bucketKey: "safety_liquidity", targetBps: 2000, toleranceBps: 500 },
          { bucketKey: "defensive_income", targetBps: 3000, toleranceBps: 500 },
          { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
          {
            bucketKey: "alternatives_illiquid",
            targetBps: 1000,
            toleranceBps: 500,
          },
        ],
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/buckets/targets",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bucketsKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: accountsKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: vehiclesKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: portfolioKeys.all });
  });

  it("useBulkAssignBuckets envía PATCH /api/buckets/assignments e invalida buckets, accounts, vehicles y portfolio", async () => {
    const responseBody: BulkAssignBucketsResponseDto = {
      updatedAccountsCount: 1,
      updatedVehiclesCount: 0,
    };

    const fetchMock = vi.fn(async () => createJsonResponse(responseBody));
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useBulkAssignBuckets(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        assignments: [
          {
            assetKind: "account",
            id: "11111111-1111-4111-8111-111111111111",
            bucketKey: "safety_liquidity",
            kidRiskLevel: 0,
          },
        ],
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/buckets/assignments",
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bucketsKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: accountsKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: vehiclesKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: portfolioKeys.all });
  });
});
