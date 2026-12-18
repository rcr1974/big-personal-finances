import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetMonthlyFlowsHistoryResponseDto,
  GetMonthlyFlowsResponseDto,
  MonthlyFlowRowDto,
  UpsertMonthlyFlowResponseDto,
} from "@/shared/contracts/monthly-flows.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import {
  monthlyFlowsKeys,
  useMonthlyFlows,
  useMonthlyFlowsHistory,
  useUpsertMonthlyFlow,
} from "@/ui/api/monthly-flows.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_ROW: MonthlyFlowRowDto = {
  accountId: ACCOUNT_ID,
  accountName: "Cuenta Nómina",
  institution: "ING",
  accountType: "checking",
  isArchived: false,
  yearMonth: "2026-11",
  openingBalanceCents: 443000,
  incomeCents: 385000,
  expenseCents: 218000,
  netCapitalMovementsCents: -124550,
  adjustmentCents: -450,
  closingBalanceCents: 485000,
  isClosed: false,
};

const SAMPLE_FLOW_RESPONSE: GetMonthlyFlowsResponseDto = {
  yearMonth: "2026-11",
  rows: [SAMPLE_ROW],
  totals: {
    openingBalanceCents: 443000,
    incomeCents: 385000,
    expenseCents: 218000,
    netCapitalMovementsCents: -124550,
    adjustmentCents: -450,
    closingBalanceCents: 485000,
    netSavingsCents: 167000,
    savingsRateRatio: 0.433766,
  },
  isMonthClosed: false,
};

const SAMPLE_HISTORY_RESPONSE: GetMonthlyFlowsHistoryResponseDto = {
  range: "6m",
  points: [
    {
      yearMonth: "2026-10",
      incomeCents: 350000,
      expenseCents: 200000,
      netSavingsCents: 150000,
      savingsRateRatio: 0.428571,
      isClosed: true,
    },
    {
      yearMonth: "2026-11",
      incomeCents: 385000,
      expenseCents: 218000,
      netSavingsCents: 167000,
      savingsRateRatio: 0.433766,
      isClosed: false,
    },
  ],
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

describe("monthly-flows.api", () => {
  it("useMonthlyFlows consulta GET /api/monthly-flows?yearMonth=... y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_FLOW_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMonthlyFlows("2026-11"), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/monthly-flows");
    expect(parsed.searchParams.get("yearMonth")).toBe("2026-11");
    expect(result.current.data?.totals.netSavingsCents).toBe(167000);
  });

  it("useMonthlyFlowsHistory consulta GET /api/monthly-flows/history?range=...", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_HISTORY_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMonthlyFlowsHistory("6m"), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/monthly-flows/history");
    expect(parsed.searchParams.get("range")).toBe("6m");
    expect(result.current.data?.points).toHaveLength(2);
  });

  it("useUpsertMonthlyFlow ejecuta PUT, devuelve warnings e invalida monthlyFlowsKeys.all y accountsKeys.all", async () => {
    const upsertResponse: UpsertMonthlyFlowResponseDto = {
      row: {
        ...SAMPLE_ROW,
        incomeCents: 400000,
        closingBalanceCents: 500000,
      },
      warnings: [
        {
          code: "LATER_ADJUSTMENTS_AFFECTED",
          yearMonth: "2026-12",
          message:
            "El cambio desplaza el saldo arrastrado de Diciembre 2026, que ya tiene un ajuste manual.",
        },
      ],
    };

    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(upsertResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpsertMonthlyFlow(), {
      wrapper: Wrapper,
    });

    let returned: UpsertMonthlyFlowResponseDto | undefined;
    await act(async () => {
      returned = await result.current.mutateAsync({
        accountId: ACCOUNT_ID,
        yearMonth: "2026-11",
        input: {
          incomeCents: 400000,
          expenseCents: 218000,
          adjustmentCents: -450,
        },
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/monthly-flows/${ACCOUNT_ID}/2026-11`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(returned?.warnings).toHaveLength(1);
    expect(returned?.warnings[0]?.yearMonth).toBe("2026-12");
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyFlowsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
  });
});
