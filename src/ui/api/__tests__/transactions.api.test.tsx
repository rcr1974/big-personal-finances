import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  ListTransactionsResponseDto,
  TransactionDto,
} from "@/shared/contracts/transactions.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import { monthlyCloseKeys } from "@/ui/api/monthly-close.api";
import {
  transactionsKeys,
  useDeleteTransaction,
  useRecordTransaction,
  useTransactions,
  useUpdateTransaction,
} from "@/ui/api/transactions.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ACCOUNT_A_ID = "11111111-1111-4111-8111-111111111111";
const VEHICLE_A_ID = "22222222-2222-4222-8222-222222222222";
const TX_ID = "33333333-3333-4333-8333-333333333333";

const SAMPLE_TX: TransactionDto = {
  id: TX_ID,
  date: "2026-11-15",
  yearMonth: "2026-11",
  type: "buy",
  sourceAccountId: ACCOUNT_A_ID,
  sourceAccountName: "Cuenta Nómina",
  targetAccountId: null,
  targetAccountName: null,
  sourceVehicleId: null,
  sourceVehicleName: null,
  targetVehicleId: VEHICLE_A_ID,
  targetVehicleName: "Fidelity MSCI World",
  amountCents: 120000,
  isFullLiquidation: false,
  notes: "Aportación mensual",
  createdAt: "2026-11-15T10:00:00.000Z",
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

describe("transactions.api", () => {
  it("consulta GET /api/transactions aplicando únicamente los filtros definidos", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse({
        transactions: [SAMPLE_TX],
        totalCount: 1,
      } satisfies ListTransactionsResponseDto),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () =>
        useTransactions({
          fromDate: "2026-11-01",
          toDate: "2026-11-30",
          type: "buy",
          accountId: ACCOUNT_A_ID,
          vehicleId: VEHICLE_A_ID,
        }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/transactions");
    expect(parsed.searchParams.get("fromDate")).toBe("2026-11-01");
    expect(parsed.searchParams.get("toDate")).toBe("2026-11-30");
    expect(parsed.searchParams.get("type")).toBe("buy");
    expect(parsed.searchParams.get("accountId")).toBe(ACCOUNT_A_ID);
    expect(parsed.searchParams.get("vehicleId")).toBe(VEHICLE_A_ID);
  });

  it("useRecordTransaction invalida transactions, accounts y vehicles", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_TX, 201),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useRecordTransaction(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        date: "2026-11-15",
        type: "buy",
        sourceAccountId: ACCOUNT_A_ID,
        targetVehicleId: VEHICLE_A_ID,
        amountCents: 120000,
        isFullLiquidation: false,
        notes: "Aportación mensual",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: transactionsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
  });

  it("useUpdateTransaction invalida transactions, accounts, vehicles y monthlyClose", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_TX, 200),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateTransaction(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        id: TX_ID,
        input: { amountCents: 150000 },
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/transactions/${TX_ID}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: transactionsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
  });

  it("useDeleteTransaction invalida transactions, accounts, vehicles y monthlyClose", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useDeleteTransaction(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync(TX_ID);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/transactions/${TX_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: transactionsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
  });
});
