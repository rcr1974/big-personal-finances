import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EvaluateStressTestResponseDto } from "@/shared/contracts/stress-test.contract";
import {
  stressTestKeys,
  useCreateCustomStressCrisis,
  useDeleteCustomStressCrisis,
  useDeleteStressTestAssumption,
  useStressTestEvaluate,
  useUpdateCustomStressCrisis,
  useUpsertStressTestAssumption,
} from "@/ui/api/stress-test.api";

const VALID_VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const VALID_CRISIS_ID = "22222222-2222-4222-8222-222222222222";
const NOW_ISO = "2026-06-15T10:00:00.000Z";

const EMPTY_SOURCE_BREAKDOWN = {
  realDataCount: 0,
  categoryProxyCount: 0,
  manualOverrideCount: 0,
  realDataValueCents: 0,
  categoryProxyValueCents: 0,
  manualOverrideValueCents: 0,
} as const;

const MINIMAL_EVALUATE_RESPONSE: EvaluateStressTestResponseDto = {
  asOfMonth: "2026-06",
  hasData: false,
  benchmarkSeriesSource: "system_reference_series",
  excludedZeroValueVehiclesCount: 0,
  negativeAccountsTotalCents: 0,
  warnings: [],
  runway: {
    safetyBucketCents: 0,
    totalCashAccountsCents: 0,
    averageClosedMonthlyExpenseCents: 0,
    closedMonthsSampleCount: 0,
    effectiveMonthlyExpenseCents: 0,
    isCustomMonthlyExpense: false,
    runwayMonthsTenths: null,
    recoveryCoverageBps: null,
  },
  sensitivity: {
    shockBps: -2500,
    analyzedPortfolioCents: 0,
    estimatedImpactCents: 0,
    estimatedDrawdownBps: 0,
    postStressPortfolioCents: 0,
    topTwoLossShareBps: 0,
    cashAccountsTotalCents: 0,
    sourceBreakdown: EMPTY_SOURCE_BREAKDOWN,
    buckets: [],
    vehicles: [],
  },
  crisisReplay: {
    activeEpisode: {
      id: "gfc_2007_2009",
      isSystem: true,
      name: "Crisis financiera global (2007–2009)",
      peakMonth: "2007-05",
      troughMonth: "2009-02",
      recoveryMonths: 49,
      msciWorldDrawdownBps: -4850,
      balanced6040DrawdownBps: -2720,
      proxyDrawdownsBps: {
        equity_global_eur: -4850,
        bond_eur_aggregate: 250,
        cash_money_market_eur: 600,
        mixed_balanced_eur: -2720,
        gold_eur: 3800,
        alternatives_illiquid: -2500,
      },
      description: null,
    },
    analyzedPortfolioCents: 0,
    estimatedImpactCents: 0,
    estimatedDrawdownBps: 0,
    postStressPortfolioCents: 0,
    deltaVsMsciWorldBps: 4850,
    deltaVsBalanced6040Bps: 2720,
    cashAccountsTotalCents: 0,
    sourceBreakdown: EMPTY_SOURCE_BREAKDOWN,
    buckets: [],
    vehicles: [],
    episodeSummaries: [],
  },
  episodes: [],
  proxyCatalog: [],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("stress-test.api hooks", () => {
  it("useStressTestEvaluate normaliza el body (omite crisisId en blanco) y envía POST /api/stress-test/evaluate", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        createJsonResponse(MINIMAL_EVALUATE_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = makeQueryClient();
    const { result } = renderHook(
      () =>
        useStressTestEvaluate(
          {
            shockBps: -2500,
            crisisId: "   ",
            customMonthlyExpenseCents: 200_000,
          },
          { keepPrevious: false },
        ),
      { wrapper: createWrapper(queryClient) },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    expect(firstCall?.[0]).toBe("/api/stress-test/evaluate");
    expect(firstCall?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(firstCall?.[1]?.body))).toEqual({
      shockBps: -2500,
      customMonthlyExpenseCents: 200_000,
    });
  });

  it("useUpsertStressTestAssumption y useDeleteStressTestAssumption invalidan caché stress-test", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          return new Response(null, { status: 204 });
        }
        return createJsonResponse({
          id: "33333333-3333-4333-8333-333333333333",
          vehicleId: VALID_VEHICLE_ID,
          mode: "proxy",
          proxyKey: "gold_eur",
          manualSensitivityBps: null,
          manualCrisisShockBps: null,
          notes: null,
          updatedAt: NOW_ISO,
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = makeQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = createWrapper(queryClient);

    const upsert = renderHook(() => useUpsertStressTestAssumption(), {
      wrapper,
    });
    await act(async () => {
      await upsert.result.current.mutateAsync({
        vehicleId: VALID_VEHICLE_ID,
        input: { mode: "proxy", proxyKey: "gold_eur" },
      });
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/stress-test/assumptions/${VALID_VEHICLE_ID}`,
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: stressTestKeys.all,
    });

    const del = renderHook(() => useDeleteStressTestAssumption(), { wrapper });
    await act(async () => {
      await del.result.current.mutateAsync(VALID_VEHICLE_ID);
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `/api/stress-test/assumptions/${VALID_VEHICLE_ID}`,
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it("CRUD de crisis personalizadas envía POST/PATCH/DELETE y useDeleteCustomStressCrisis excluye el crisisId borrado de la invalidación", async () => {
    const crisisPayload = {
      name: "Crisis Eurozona 2011",
      peakMonth: "2011-04",
      troughMonth: "2011-09",
      recoveryMonths: 15,
      msciWorldDrawdownBps: -1850,
      balanced6040DrawdownBps: -980,
      bondEurDrawdownBps: 150,
      cashEurDrawdownBps: 40,
      goldEurDrawdownBps: 1450,
      alternativesDrawdownBps: -1100,
      description: null,
    };

    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          return new Response(null, { status: 204 });
        }
        return createJsonResponse(
          {
            id: VALID_CRISIS_ID,
            ...crisisPayload,
            createdAt: NOW_ISO,
            updatedAt: NOW_ISO,
          },
          init?.method === "POST" ? 201 : 200,
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = makeQueryClient();
    const wrapper = createWrapper(queryClient);

    const createHook = renderHook(() => useCreateCustomStressCrisis(), {
      wrapper,
    });
    await act(async () => {
      await createHook.result.current.mutateAsync(crisisPayload);
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/stress-test/custom-crises");

    const updateHook = renderHook(() => useUpdateCustomStressCrisis(), {
      wrapper,
    });
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        id: VALID_CRISIS_ID,
        input: crisisPayload,
      });
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `/api/stress-test/custom-crises/${VALID_CRISIS_ID}`,
    );

    queryClient.setQueryData(
      stressTestKeys.evaluate({ shockBps: -2000, crisisId: VALID_CRISIS_ID }),
      MINIMAL_EVALUATE_RESPONSE,
    );
    queryClient.setQueryData(
      stressTestKeys.evaluate({ shockBps: -2000 }),
      MINIMAL_EVALUATE_RESPONSE,
    );

    const onBeforeInvalidate = vi.fn();
    const deleteHook = renderHook(
      () => useDeleteCustomStressCrisis({ onBeforeInvalidate }),
      { wrapper },
    );
    await act(async () => {
      await deleteHook.result.current.mutateAsync(VALID_CRISIS_ID);
    });

    expect(onBeforeInvalidate).toHaveBeenCalledWith(VALID_CRISIS_ID);
    expect(
      queryClient.getQueryData(
        stressTestKeys.evaluate({ shockBps: -2000, crisisId: VALID_CRISIS_ID }),
      ),
    ).toBeUndefined();
    expect(
      queryClient.getQueryState(stressTestKeys.evaluate({ shockBps: -2000 }))
        ?.isInvalidated,
    ).toBe(true);
  });
});
