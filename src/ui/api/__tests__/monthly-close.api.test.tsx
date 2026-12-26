import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CloseEmptyMonthResponseDto,
  ExecuteMonthlyCloseResponseDto,
  GetMonthlyCloseDraftResponseDto,
  MonthlyClosePayloadInput,
  PreviewMonthlyCloseResponseDto,
  SaveMonthlyCloseDraftResponseDto,
  SuggestMonthlyCloseValuationsResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { accountsKeys } from "@/ui/api/accounts.api";
import {
  monthlyCloseKeys,
  useCloseEmptyMonth,
  useExecuteMonthlyClose,
  useMonthlyCloseDraft,
  usePreviewMonthlyClose,
  useSaveMonthlyCloseDraft,
  useSuggestMonthlyCloseValuations,
} from "@/ui/api/monthly-close.api";
import { monthlyFlowsKeys } from "@/ui/api/monthly-flows.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const VEHICLE_ID = "22222222-2222-4222-8222-222222222222";

const SAMPLE_DRAFT: GetMonthlyCloseDraftResponseDto = {
  yearMonth: "2026-11",
  isMonthClosed: false,
  skippedMonths: ["2026-10"],
  transactions: [],
  accountFlows: [
    {
      accountId: ACCOUNT_ID,
      accountName: "Cuenta Nómina",
      institution: "ING",
      accountType: "checking",
      isArchived: false,
      yearMonth: "2026-11",
      openingBalanceCents: 400000,
      incomeCents: 350000,
      expenseCents: 200000,
      netCapitalMovementsCents: -50000,
      adjustmentCents: 0,
      closingBalanceCents: 500000,
      isClosed: false,
    },
  ],
  vehicleValuations: [
    {
      vehicleId: VEHICLE_ID,
      vehicleName: "MSCI World ETF",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: null,
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 1000000,
      netVehicleFlowsInMonthCents: 50000,
      totalValueCents: 1000000,
      hasExplicitValuation: false,
      infoUnits: null,
      infoUnitPriceCents: null,
    },
  ],
};

const SAMPLE_PAYLOAD: MonthlyClosePayloadInput = {
  yearMonth: "2026-11",
  flows: [
    {
      accountId: ACCOUNT_ID,
      incomeCents: 350000,
      expenseCents: 200000,
      adjustmentCents: 0,
    },
  ],
  valuations: [
    {
      vehicleId: VEHICLE_ID,
      totalValueCents: 1120000,
      infoUnits: null,
      infoUnitPriceCents: null,
    },
  ],
};

const SAMPLE_PREVIEW: PreviewMonthlyCloseResponseDto = {
  yearMonth: "2026-11",
  before: {
    liquidityCents: 400000,
    portfolioCents: 1000000,
    netWorthCents: 1400000,
  },
  after: {
    liquidityCents: 500000,
    portfolioCents: 1120000,
    netWorthCents: 1620000,
  },
  netWorthDeltaCents: 220000,
  netWorthDeltaRatio: 0.157143,
  monthlySavingsCents: 150000,
  savingsRateRatio: 0.428571,
  anomalies: [],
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

describe("monthly-close.api", () => {
  it("useMonthlyCloseDraft solicita GET /api/monthly-close/draft sin query cuando yearMonth es undefined y con ?yearMonth cuando se indica", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_DRAFT),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const autoHook = renderHook(() => useMonthlyCloseDraft(), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(autoHook.result.current.isSuccess).toBe(true);
    });
    expect(String(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(
      "/api/monthly-close/draft",
    );

    const explicitHook = renderHook(() => useMonthlyCloseDraft("2026-11"), {
      wrapper: Wrapper,
    });
    await waitFor(() => {
      expect(explicitHook.result.current.isSuccess).toBe(true);
    });
    expect(String(fetchMock.mock.calls[1]?.[0] ?? "")).toBe(
      "/api/monthly-close/draft?yearMonth=2026-11",
    );
  });

  it("usePreviewMonthlyClose invoca POST /api/monthly-close/preview sin invalidar cachés", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_PREVIEW),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => usePreviewMonthlyClose(), {
      wrapper: Wrapper,
    });

    let previewResult: PreviewMonthlyCloseResponseDto | undefined;
    await act(async () => {
      previewResult = await result.current.mutateAsync(SAMPLE_PAYLOAD);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monthly-close/preview",
      expect.objectContaining({ method: "POST" }),
    );
    expect(previewResult?.netWorthDeltaCents).toBe(220000);
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("useSaveMonthlyCloseDraft invoca PUT /api/monthly-close/draft e invalida las 5 cachés obligatorias", async () => {
    const saveResponse: SaveMonthlyCloseDraftResponseDto = {
      yearMonth: "2026-11",
      savedFlowsCount: 1,
      savedValuationsCount: 1,
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(saveResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useSaveMonthlyCloseDraft(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync(SAMPLE_PAYLOAD);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monthly-close/draft",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyFlowsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
  });

  it("useExecuteMonthlyClose invoca POST /api/monthly-close/execute e invalida las 5 cachés obligatorias", async () => {
    const executeResponse: ExecuteMonthlyCloseResponseDto = {
      yearMonth: "2026-11",
      closedAccountsCount: 1,
      savedValuationsCount: 1,
      summary: SAMPLE_PREVIEW,
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(executeResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useExecuteMonthlyClose(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync(SAMPLE_PAYLOAD);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monthly-close/execute",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyFlowsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
  });

  it("useCloseEmptyMonth invoca POST /api/monthly-close/close-empty e invalida las 5 cachés obligatorias", async () => {
    const closeEmptyResponse: CloseEmptyMonthResponseDto = {
      yearMonth: "2026-10",
      closedAccountsCount: 1,
      carriedValuationsCount: 1,
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(closeEmptyResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useCloseEmptyMonth(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({ yearMonth: "2026-10" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monthly-close/close-empty",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyCloseKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: monthlyFlowsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: accountsKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
  });

  it("useSuggestMonthlyCloseValuations invoca POST /api/monthly-close/suggest-valuations sin invalidar cachés", async () => {
    const suggestResponse: SuggestMonthlyCloseValuationsResponseDto = {
      yearMonth: "2026-11",
      isPartialMonth: false,
      priceMode: "raw",
      eligibleCount: 1,
      excludedCount: 1,
      suggestions: [
        {
          vehicleId: VEHICLE_ID,
          vehicleName: "Vanguard FTSE All-World UCITS ETF",
          institution: "MyInvestor",
          yahooTicker: "VWCE.DE",
          currency: "EUR",
          lastTradingDate: "2026-11-30",
          infoUnits: "45.2000",
          closePrice: "136.42",
          suggestedUnitPriceCents: 13642,
          suggestedTotalValueCents: 616618,
          previousValueCents: 598000,
          deltaVsPreviousBps: 311,
        },
      ],
      excluded: [
        {
          vehicleId: "33333333-3333-4333-8333-333333333333",
          vehicleName: "Apple Inc.",
          institution: "IBKR",
          yahooTicker: "AAPL",
          currency: "USD",
          reason: "non_eur_currency",
          message: "Excluido: cotiza en USD",
        },
      ],
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(suggestResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useSuggestMonthlyCloseValuations(), {
      wrapper: Wrapper,
    });

    let response: SuggestMonthlyCloseValuationsResponseDto | undefined;
    await act(async () => {
      response = await result.current.mutateAsync({ yearMonth: "2026-11" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monthly-close/suggest-valuations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ yearMonth: "2026-11" }),
      }),
    );
    expect(response?.eligibleCount).toBe(1);
    expect(response?.suggestions[0]?.suggestedTotalValueCents).toBe(616618);
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
