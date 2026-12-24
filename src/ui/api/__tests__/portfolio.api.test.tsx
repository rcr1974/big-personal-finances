import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetPortfolioOverviewResponseDto,
  GetVehicleDetailResponseDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  portfolioKeys,
  useDeleteValuation,
  usePortfolioOverview,
  useUpsertValuation,
  useVehicleDetail,
} from "@/ui/api/portfolio.api";
import { useRecordTransaction } from "@/ui/api/transactions.api";
import { useCreateVehicle, vehiclesKeys } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";
const VALUATION_ID = "33333333-3333-4333-8333-333333333333";
const TX_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_VEHICLE: VehicleDto = {
  id: VEHICLE_ID,
  name: "Fidelity MSCI World Index Fund",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3850000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  infoUpdatedAt: "2026-11-30T10:00:00.000Z",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const SAMPLE_OVERVIEW: GetPortfolioOverviewResponseDto = {
  asOfMonth: "2026-11",
  range: "1y",
  kpis: {
    totalValueCents: 4622000,
    netContributedCents: 3850000,
    gainLossCents: 772000,
    gainLossRatio: 0.200519,
    hasEstimatedPositions: false,
  },
  positions: [
    {
      vehicle: SAMPLE_VEHICLE,
      currentValueCents: 4622000,
      netContributedCents: 3850000,
      gainLossCents: 772000,
      gainLossRatio: 0.200519,
      weightRatio: 1,
      isEstimated: false,
      lastValuationMonth: "2026-11",
    },
  ],
  portfolioHistory: [
    {
      yearMonth: "2026-11",
      totalValueCents: 4622000,
      netContributedCents: 3850000,
      gainLossCents: 772000,
      gainLossRatio: 0.200519,
      isEstimated: false,
    },
  ],
};

const SAMPLE_VALUATION: ValuationDto = {
  id: VALUATION_ID,
  vehicleId: VEHICLE_ID,
  yearMonth: "2026-11",
  totalValueCents: 4622000,
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  monthlyChangeCents: 122000,
  monthlyChangeRatio: 0.027111,
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const SAMPLE_DETAIL: GetVehicleDetailResponseDto = {
  asOfMonth: "2026-11",
  range: "6m",
  position: {
    vehicle: SAMPLE_VEHICLE,
    currentValueCents: 4622000,
    netContributedCents: 3850000,
    gainLossCents: 772000,
    gainLossRatio: 0.200519,
    weightRatio: 1,
    isEstimated: false,
    lastValuationMonth: "2026-11",
  },
  vehicleHistory: [
    {
      yearMonth: "2026-11",
      totalValueCents: 4622000,
      netContributedCents: 3850000,
      gainLossCents: 772000,
      gainLossRatio: 0.200519,
      isEstimated: false,
      monthlyChangeCents: 122000,
    },
  ],
  valuations: [SAMPLE_VALUATION],
  transactions: [],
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

describe("portfolio.api", () => {
  it("usePortfolioOverview consulta GET /api/portfolio con range e includeArchived y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_OVERVIEW),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () =>
        usePortfolioOverview({
          range: "1y",
          includeArchived: true,
        }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/portfolio");
    expect(parsed.searchParams.get("range")).toBe("1y");
    expect(parsed.searchParams.get("includeArchived")).toBe("true");
    expect(result.current.data?.kpis.totalValueCents).toBe(4622000);
  });

  it("useVehicleDetail consulta GET /api/portfolio/:id?range=...", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_DETAIL),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useVehicleDetail(VEHICLE_ID, "6m"), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe(`/api/portfolio/${VEHICLE_ID}`);
    expect(parsed.searchParams.get("range")).toBe("6m");
    expect(result.current.data?.position.vehicle.name).toBe(
      "Fidelity MSCI World Index Fund",
    );
  });

  it("useVehicleDetail incluye asOfMonth en la queryKey y evita colisiones de caché entre meses", async () => {
    const detailOct: GetVehicleDetailResponseDto = {
      ...SAMPLE_DETAIL,
      asOfMonth: "2026-10",
    };
    const detailNov: GetVehicleDetailResponseDto = {
      ...SAMPLE_DETAIL,
      asOfMonth: "2026-11",
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(detailOct))
      .mockResolvedValueOnce(createJsonResponse(detailNov));
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result, rerender } = renderHook(
      ({ asOfMonth }: { asOfMonth: string }) =>
        useVehicleDetail(VEHICLE_ID, "6m", asOfMonth),
      {
        wrapper: Wrapper,
        initialProps: { asOfMonth: "2026-10" },
      },
    );

    await waitFor(() => {
      expect(result.current.data?.asOfMonth).toBe("2026-10");
    });

    rerender({ asOfMonth: "2026-11" });

    await waitFor(() => {
      expect(result.current.data?.asOfMonth).toBe("2026-11");
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(portfolioKeys.detail(VEHICLE_ID, "6m", "2026-10")).not.toEqual(
      portfolioKeys.detail(VEHICLE_ID, "6m", "2026-11"),
    );
  });

  it("useUpsertValuation ejecuta PUT e invalida portfolioKeys.all y vehiclesKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_VALUATION),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpsertValuation(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        vehicleId: VEHICLE_ID,
        yearMonth: "2026-11",
        input: {
          totalValueCents: 4622000,
          infoUnits: "312.5",
          infoUnitPriceCents: 14790,
        },
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/valuations/${VEHICLE_ID}/2026-11`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
  });

  it("useDeleteValuation ejecuta DELETE e invalida portfolioKeys.all y vehiclesKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useDeleteValuation(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        vehicleId: VEHICLE_ID,
        yearMonth: "2026-11",
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/valuations/${VEHICLE_ID}/2026-11`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
  });

  it("mutaciones de vehículos y transacciones invalidan también portfolioKeys.all", async () => {
    const sampleTx: TransactionDto = {
      id: TX_ID,
      date: "2026-11-15",
      yearMonth: "2026-11",
      type: "buy",
      sourceAccountId: ACCOUNT_ID,
      sourceAccountName: "Cuenta Nómina",
      targetAccountId: null,
      targetAccountName: null,
      sourceVehicleId: null,
      sourceVehicleName: null,
      targetVehicleId: VEHICLE_ID,
      targetVehicleName: SAMPLE_VEHICLE.name,
      amountCents: 100000,
      isFullLiquidation: false,
      notes: null,
      createdAt: "2026-11-15T10:00:00.000Z",
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(SAMPLE_VEHICLE, 201))
      .mockResolvedValueOnce(createJsonResponse(sampleTx, 201));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result: createVehicleHook } = renderHook(() => useCreateVehicle(), {
      wrapper: Wrapper,
    });
    const { result: recordTxHook } = renderHook(() => useRecordTransaction(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await createVehicleHook.current.mutateAsync({
        name: SAMPLE_VEHICLE.name,
        isinOrTicker: SAMPLE_VEHICLE.isinOrTicker,
        type: SAMPLE_VEHICLE.type,
        institution: SAMPLE_VEHICLE.institution,
        initialValueCents: SAMPLE_VEHICLE.initialValueCents,
        startMonth: SAMPLE_VEHICLE.startMonth,
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });

    invalidateSpy.mockClear();

    await act(async () => {
      await recordTxHook.current.mutateAsync({
        date: "2026-11-15",
        type: "buy",
        sourceAccountId: ACCOUNT_ID,
        targetVehicleId: VEHICLE_ID,
        amountCents: 100000,
        isFullLiquidation: false,
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
  });
});
