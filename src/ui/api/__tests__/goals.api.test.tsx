import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type {
  GetAnnualGoalsResponseDto,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import type { ExecuteMonthlyCloseResponseDto } from "@/shared/contracts/monthly-close.contract";
import type { UpsertMonthlyFlowResponseDto } from "@/shared/contracts/monthly-flows.contract";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { useUpdateAccount } from "@/ui/api/accounts.api";
import {
  goalsKeys,
  useAnnualGoals,
  useCreateGoal,
  useDeleteGoal,
  useUpdateGoal,
} from "@/ui/api/goals.api";
import { useExecuteMonthlyClose } from "@/ui/api/monthly-close.api";
import { useUpsertMonthlyFlow } from "@/ui/api/monthly-flows.api";
import { useUpsertValuation } from "@/ui/api/portfolio.api";
import { useRecordTransaction } from "@/ui/api/transactions.api";
import { useUpdateVehicle } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GOAL_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";
const TX_ID = "44444444-4444-4444-8444-444444444444";
const VALUATION_ID = "55555555-5555-4555-8555-555555555555";

const SAMPLE_GOAL: GoalDto = {
  id: GOAL_ID,
  year: 2026,
  name: "Ahorro neto anual",
  type: "annual_savings",
  scope: "global",
  scopeIds: [],
  scopeLabels: ["Global"],
  targetCents: 1800000,
  priorAccumulatedCents: 0,
  currentCents: 1620000,
  remainingCents: 180000,
  progressRatio: 0.9,
  expectedPaceRatio: 11 / 12,
  projectedYearEndCents: 1767273,
  status: "on_track",
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-11-10T10:00:00.000Z",
};

const SAMPLE_RESPONSE: GetAnnualGoalsResponseDto = {
  year: 2026,
  monthsElapsed: 11,
  expectedPaceRatio: 11 / 12,
  goals: [SAMPLE_GOAL],
  summary: {
    totalCount: 1,
    onTrackOrCompletedCount: 1,
    attentionNeededCount: 0,
  },
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("goals.api", () => {
  it("useAnnualGoals consulta GET /api/goals?year=... y valida la respuesta con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAnnualGoals(2026), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/goals");
    expect(parsed.searchParams.get("year")).toBe("2026");
    expect(result.current.data?.goals).toHaveLength(1);
    expect(result.current.data?.summary.onTrackOrCompletedCount).toBe(1);
  });

  it("useCreateGoal invoca POST /api/goals e invalida goalsKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_GOAL, 201),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useCreateGoal(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        year: 2026,
        name: "Ahorro neto anual",
        type: "annual_savings",
        scope: "global",
        scopeIds: [],
        targetCents: 1800000,
        priorAccumulatedCents: 0,
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/goals",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });
  });

  it("useUpdateGoal invoca PATCH /api/goals/:id e invalida goalsKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse({ ...SAMPLE_GOAL, targetCents: 2000000 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateGoal(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: GOAL_ID,
        input: { targetCents: 2000000 },
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/goals/${GOAL_ID}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });
  });

  it("useDeleteGoal invoca DELETE /api/goals/:id (204) e invalida goalsKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useDeleteGoal(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync(GOAL_ID);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/goals/${GOAL_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });
  });

  it("mutaciones de flujos, transacciones, valoraciones, cierre mensual, cuentas y vehículos invalidan goalsKeys.all", async () => {
    const flowResponse: UpsertMonthlyFlowResponseDto = {
      row: {
        accountId: ACCOUNT_ID,
        accountName: "Cuenta Nómina",
        institution: "ING",
        accountType: "checking",
        isArchived: false,
        yearMonth: "2026-11",
        openingBalanceCents: 100000,
        incomeCents: 300000,
        expenseCents: 150000,
        netCapitalMovementsCents: 0,
        adjustmentCents: 0,
        closingBalanceCents: 250000,
        isClosed: false,
      },
      warnings: [],
    };
    const txResponse: TransactionDto = {
      id: TX_ID,
      date: "2026-11-10",
      yearMonth: "2026-11",
      type: "buy",
      sourceAccountId: ACCOUNT_ID,
      sourceAccountName: "Cuenta Nómina",
      targetAccountId: null,
      targetAccountName: null,
      sourceVehicleId: null,
      sourceVehicleName: null,
      targetVehicleId: VEHICLE_ID,
      targetVehicleName: "MSCI World",
      amountCents: 50000,
      isFullLiquidation: false,
      notes: null,
      createdAt: "2026-11-10T10:00:00.000Z",
    };
    const valuationResponse: ValuationDto = {
      id: VALUATION_ID,
      vehicleId: VEHICLE_ID,
      yearMonth: "2026-11",
      totalValueCents: 1500000,
      infoUnits: null,
      infoUnitPriceCents: null,
      monthlyChangeCents: 50000,
      monthlyChangeRatio: 0.034,
      updatedAt: "2026-11-30T10:00:00.000Z",
    };
    const closeResponse: ExecuteMonthlyCloseResponseDto = {
      yearMonth: "2026-11",
      closedAccountsCount: 1,
      savedValuationsCount: 1,
      summary: {
        yearMonth: "2026-11",
        before: {
          liquidityCents: 100000,
          portfolioCents: 1450000,
          netWorthCents: 1550000,
        },
        after: {
          liquidityCents: 250000,
          portfolioCents: 1500000,
          netWorthCents: 1750000,
        },
        netWorthDeltaCents: 200000,
        netWorthDeltaRatio: 0.129,
        monthlySavingsCents: 150000,
        savingsRateRatio: 0.5,
        anomalies: [],
      },
    };
    const accountResponse: AccountDto = {
      id: ACCOUNT_ID,
      name: "Cuenta Nómina Renombrada",
      type: "checking",
      institution: "ING",
      initialBalanceCents: 100000,
      currentBalanceCents: 250000,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: true,
      archivedAt: null,
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-11-10T10:00:00.000Z",
    };
    const vehicleResponse: VehicleDto = {
      id: VEHICLE_ID,
      name: "MSCI World Renombrado",
      isinOrTicker: null,
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1000000,
      currentValueCents: 1500000,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: true,
      archivedAt: null,
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-11-10T10:00:00.000Z",
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(flowResponse))
      .mockResolvedValueOnce(createJsonResponse(txResponse, 201))
      .mockResolvedValueOnce(createJsonResponse(valuationResponse))
      .mockResolvedValueOnce(createJsonResponse(closeResponse))
      .mockResolvedValueOnce(createJsonResponse(accountResponse))
      .mockResolvedValueOnce(createJsonResponse(vehicleResponse));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const flowHook = renderHook(() => useUpsertMonthlyFlow(), {
      wrapper: Wrapper,
    });
    const txHook = renderHook(() => useRecordTransaction(), {
      wrapper: Wrapper,
    });
    const valHook = renderHook(() => useUpsertValuation(), {
      wrapper: Wrapper,
    });
    const closeHook = renderHook(() => useExecuteMonthlyClose(), {
      wrapper: Wrapper,
    });
    const accountHook = renderHook(() => useUpdateAccount(), {
      wrapper: Wrapper,
    });
    const vehicleHook = renderHook(() => useUpdateVehicle(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await flowHook.result.current.mutateAsync({
        accountId: ACCOUNT_ID,
        yearMonth: "2026-11",
        input: { incomeCents: 300000, expenseCents: 150000, adjustmentCents: 0 },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });

    invalidateSpy.mockClear();
    await act(async () => {
      await txHook.result.current.mutateAsync({
        date: "2026-11-10",
        type: "buy",
        sourceAccountId: ACCOUNT_ID,
        targetVehicleId: VEHICLE_ID,
        amountCents: 50000,
        isFullLiquidation: false,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });

    invalidateSpy.mockClear();
    await act(async () => {
      await valHook.result.current.mutateAsync({
        vehicleId: VEHICLE_ID,
        yearMonth: "2026-11",
        input: { totalValueCents: 1500000 },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });

    invalidateSpy.mockClear();
    await act(async () => {
      await closeHook.result.current.mutateAsync({
        yearMonth: "2026-11",
        flows: [],
        valuations: [],
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });

    invalidateSpy.mockClear();
    await act(async () => {
      await accountHook.result.current.mutateAsync({
        id: ACCOUNT_ID,
        input: { name: "Cuenta Nómina Renombrada" },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });

    invalidateSpy.mockClear();
    await act(async () => {
      await vehicleHook.result.current.mutateAsync({
        id: VEHICLE_ID,
        input: { name: "MSCI World Renombrado" },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: goalsKeys.all });
  });
});
