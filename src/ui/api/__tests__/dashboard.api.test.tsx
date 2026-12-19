import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import { dashboardKeys, useDashboardSnapshot } from "@/ui/api/dashboard.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_SNAPSHOT: GetDashboardSnapshotResponseDto = {
  asOfMonth: "2026-12",
  range: "1y",
  hasData: true,
  pendingCloseMonth: "2026-11",
  kpis: {
    netWorthCents: 14285000,
    netWorthMoMDeltaCents: 245000,
    netWorthMoMDeltaRatio: 0.01745,
    hasEstimatedValues: true,
    liquidityCents: 2431000,
    liquidityShareRatio: 0.170178,
    portfolioCents: 11854000,
    portfolioGainLossCents: 1854000,
    portfolioGainLossRatio: 0.1854,
    monthlySavingsCents: 128000,
    savingsRateRatio: 0.3422,
    savingsReferenceMonth: "2026-11",
    isSavingsMonthClosed: true,
  },
  netWorthHistory: [
    {
      yearMonth: "2026-11",
      liquidityCents: 2300000,
      portfolioCents: 11740000,
      netWorthCents: 14040000,
      isEstimated: false,
    },
    {
      yearMonth: "2026-12",
      liquidityCents: 2431000,
      portfolioCents: 11854000,
      netWorthCents: 14285000,
      isEstimated: true,
    },
  ],
  distribution: {
    totalPositiveAssetsCents: 14285000,
    byAssetType: [
      {
        key: "fund",
        label: "Fondos de inversión",
        amountCents: 7842000,
        shareRatio: 0.548967,
      },
      {
        key: "liquidity",
        label: "Liquidez",
        amountCents: 2431000,
        shareRatio: 0.170178,
      },
      {
        key: "etf",
        label: "ETFs",
        amountCents: 2212000,
        shareRatio: 0.154848,
      },
      {
        key: "pension_plan",
        label: "Planes de pensiones",
        amountCents: 1800000,
        shareRatio: 0.126006,
      },
    ],
    byInstitution: [
      {
        key: "MyInvestor",
        label: "MyInvestor",
        amountCents: 7842000,
        shareRatio: 0.548967,
      },
      {
        key: "ING",
        label: "ING",
        amountCents: 2431000,
        shareRatio: 0.170178,
      },
      {
        key: "Interactive Brokers",
        label: "Interactive Brokers",
        amountCents: 2212000,
        shareRatio: 0.154848,
      },
      {
        key: "Indexa Capital",
        label: "Indexa Capital",
        amountCents: 1800000,
        shareRatio: 0.126006,
      },
    ],
  },
  goalsPulse: {
    year: 2026,
    totalGoalsCount: 1,
    topGoals: [],
  },
  accountsSummary: [
    {
      accountId: "11111111-1111-4111-8111-111111111111",
      name: "Cuenta Nómina",
      institution: "ING",
      type: "checking",
      closingBalanceCents: 2431000,
      isClosed: true,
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

describe("dashboard.api", () => {
  it("expone dashboardKeys coherentes para invalidación y caché por rango", () => {
    expect(dashboardKeys.all).toEqual(["dashboard"]);
    expect(dashboardKeys.snapshot("6m")).toEqual(["dashboard", "6m"]);
    expect(dashboardKeys.snapshot("1y")).toEqual(["dashboard", "1y"]);
    expect(dashboardKeys.snapshot("all")).toEqual(["dashboard", "all"]);
  });

  it("useDashboardSnapshot consulta GET /api/dashboard?range=1y por defecto y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_SNAPSHOT),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDashboardSnapshot(), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/dashboard");
    expect(parsed.searchParams.get("range")).toBe("1y");
    expect(result.current.data?.kpis.netWorthCents).toBe(14285000);
  });

  it("envía el parámetro range seleccionado (6m / all) en la petición", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input), "http://localhost");
      const range = url.searchParams.get("range") === "6m" ? "6m" : "all";
      return createJsonResponse({ ...SAMPLE_SNAPSHOT, range });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result, rerender } = renderHook(
      ({ range }: { range: "6m" | "1y" | "all" }) =>
        useDashboardSnapshot(range),
      {
        wrapper: Wrapper,
        initialProps: { range: "6m" },
      },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/api/dashboard?range=6m");

    rerender({ range: "all" });

    await waitFor(() => {
      expect(result.current.data?.range).toBe("all");
    });
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      "/api/dashboard?range=all",
    );
  });

  it("propaga el error cuando la API devuelve error o un payload inválido según Zod", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Error temporal al calcular el snapshot",
          },
          500,
        ),
      )
      .mockResolvedValueOnce(createJsonResponse({ invalid: true }, 200));
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const first = renderHook(() => useDashboardSnapshot("1y"), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(first.result.current.isError).toBe(true);
    });
    expect(first.result.current.error?.message).toBe(
      "Error temporal al calcular el snapshot",
    );

    const second = renderHook(() => useDashboardSnapshot("6m"), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(second.result.current.isError).toBe(true);
    });
  });
});
