import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetInstrumentDividendsResponseDto } from "@/shared/contracts/dividends.contract";
import type {
  GetInstrumentXRayResponseDto,
  ListKnownXRayHoldingsResponseDto,
  PreviewYahooXRayResponseDto,
} from "@/shared/contracts/xray.contract";
import {
  enrichmentKeys,
  useInstrumentDividends,
  useInstrumentXRay,
  useKnownXRayHoldings,
  usePreviewYahooXRay,
  useRefreshInstrumentDividends,
  useRefreshInstrumentXRay,
  useSaveManualXRayComposition,
  useVehicleXRay,
} from "@/ui/api/enrichment.api";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "11111111-1111-4111-8111-111111111111";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";
const SNAPSHOT_ID = "22222222-2222-4222-8222-222222222222";

const SAMPLE_XRAY: GetInstrumentXRayResponseDto = {
  scope: "analysis",
  instrumentId: INSTRUMENT_ID,
  instrumentName: "Vanguard FTSE All-World UCITS ETF",
  yahooTicker: "VWCE.DE",
  snapshot: {
    id: SNAPSHOT_ID,
    scope: "analysis",
    instrumentId: INSTRUMENT_ID,
    targetId: INSTRUMENT_ID,
    yahooTicker: "VWCE.DE",
    coverageStatus: "full",
    assetAllocation: {
      stockBps: 9840,
      bondBps: 10,
      cashBps: 110,
      otherBps: 40,
    },
    assetAllocationSource: "yahoo",
    valuation: {
      peHundredths: 2145,
      pbHundredths: 312,
      peCategoryHundredths: 1980,
      pbCategoryHundredths: 285,
    },
    topHoldings: [
      {
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 412,
        source: "yahoo",
        yahooWeightBps: null,
      },
    ],
    sectorWeights: [{ sector: "technology", weightBps: 2480 }],
    sectorWeightsSource: "yahoo",
    compositionOrigin: "yahoo",
    totalHoldingsWeightBps: 412,
    hasWeightOverflow: false,
    fetchedAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
  },
};

const SAMPLE_DIVIDENDS: GetInstrumentDividendsResponseDto = {
  scope: "watchlist",
  instrumentId: INSTRUMENT_ID,
  instrumentName: "Vanguard FTSE All-World High Dividend Yield UCITS ETF",
  yahooTicker: "VHYL.AS",
  hasSnapshot: true,
  fetchedAt: "2026-12-20T10:00:00.000Z",
  fromDate: "2016-01-01",
  toDate: "2026-12-20",
  currency: "EUR",
  isNonEurCurrency: false,
  summary: {
    lastFullYear: {
      year: 2025,
      totalAmountText: "2.184",
      paymentsCount: 4,
      yoyChangeBps: 742,
    },
    cagr5yBps: 685,
    cagrFromYear: 2020,
    cagrToYear: 2025,
    totalPaymentsCount: 40,
    splitsCount: 1,
    firstEventYear: 2016,
  },
  annualRows: [
    {
      year: 2025,
      isCurrentPartialYear: false,
      paymentsCount: 4,
      totalAmountText: "2.184",
      yoyChangeBps: 742,
      payments: [{ date: "2025-12-18", amount: "0.582" }],
    },
  ],
  splits: [
    {
      date: "2024-06-10",
      numerator: 2,
      denominator: 1,
      splitRatio: "2:1",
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
    defaultOptions: { queries: { retry: false } },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("enrichment.api", () => {
  it("useInstrumentXRay respeta enabled=false y consulta la ruta correcta por ámbito", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_XRAY),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    renderHook(
      () => useInstrumentXRay("analysis", INSTRUMENT_ID, { enabled: false }),
      { wrapper: Wrapper },
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const { result } = renderHook(
      () => useInstrumentXRay("analysis", INSTRUMENT_ID, { enabled: true }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/instruments/${INSTRUMENT_ID}/xray`,
      expect.any(Object),
    );
    expect(result.current.data?.snapshot?.coverageStatus).toBe("full");
  });

  it("useInstrumentDividends consulta /api/watchlist/:id/dividends cuando scope es watchlist", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_DIVIDENDS),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () => useInstrumentDividends("watchlist", INSTRUMENT_ID),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/watchlist/${INSTRUMENT_ID}/dividends`,
      expect.any(Object),
    );
    expect(result.current.data?.currency).toBe("EUR");
  });

  it("useRefreshInstrumentXRay actualiza caché e invalida X-Ray, solapamiento y ficha de análisis", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_XRAY),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useRefreshInstrumentXRay(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        scope: "analysis",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "VWCE.DE",
        saveYahooTicker: true,
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/yahoo/xray/refresh",
      expect.objectContaining({
        method: "POST",
      }),
    );
    expect(
      queryClient.getQueryData(enrichmentKeys.xray("analysis", INSTRUMENT_ID)),
    ).toEqual(SAMPLE_XRAY);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.xray("analysis", INSTRUMENT_ID),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.xrayOverlapPrefix("analysis"),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.list(),
    });
  });

  it("useRefreshInstrumentDividends actualiza caché e invalida dividendos y ficha de watchlist", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_DIVIDENDS),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useRefreshInstrumentDividends(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        scope: "watchlist",
        instrumentId: INSTRUMENT_ID,
        yahooTicker: "VHYL.AS",
        saveYahooTicker: true,
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/yahoo/dividends/refresh",
      expect.objectContaining({
        method: "POST",
      }),
    );
    expect(
      queryClient.getQueryData(
        enrichmentKeys.dividends("watchlist", INSTRUMENT_ID),
      ),
    ).toEqual(SAMPLE_DIVIDENDS);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.dividends("watchlist", INSTRUMENT_ID),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.list(),
    });
  });

  it("useVehicleXRay consulta /api/vehicles/:id/xray y respeta enabled=false", async () => {
    const vehicleXRay: GetInstrumentXRayResponseDto = {
      ...SAMPLE_XRAY,
      scope: "vehicle",
      instrumentId: VEHICLE_ID,
      snapshot: {
        ...SAMPLE_XRAY.snapshot!,
        scope: "vehicle",
        instrumentId: VEHICLE_ID,
        targetId: VEHICLE_ID,
      },
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(vehicleXRay),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    renderHook(() => useVehicleXRay(VEHICLE_ID, { enabled: false }), {
      wrapper: Wrapper,
    });
    expect(fetchMock).not.toHaveBeenCalled();

    const { result } = renderHook(() => useVehicleXRay(VEHICLE_ID), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/vehicles/${VEHICLE_ID}/xray`,
      expect.any(Object),
    );
    expect(result.current.data?.scope).toBe("vehicle");
  });

  it("usePreviewYahooXRay consulta /api/market-data/yahoo/xray/preview sin invalidar caché", async () => {
    const previewDto: PreviewYahooXRayResponseDto = {
      yahooTicker: "VWCE.DE",
      shortName: "Vanguard FTSE All-World",
      coverageStatus: "full",
      assetAllocation: SAMPLE_XRAY.snapshot!.assetAllocation,
      valuation: SAMPLE_XRAY.snapshot!.valuation,
      topHoldings: SAMPLE_XRAY.snapshot!.topHoldings,
      sectorWeights: SAMPLE_XRAY.snapshot!.sectorWeights,
      fetchedAt: "2026-12-20T10:00:00.000Z",
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(previewDto),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => usePreviewYahooXRay(), {
      wrapper: Wrapper,
    });

    const data = await act(() =>
      result.current.mutateAsync({ yahooTicker: "VWCE.DE" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/yahoo/xray/preview",
      expect.objectContaining({ method: "POST" }),
    );
    expect(data.yahooTicker).toBe("VWCE.DE");
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("useKnownXRayHoldings consulta /api/instruments/xray-known-holdings", async () => {
    const knownDto: ListKnownXRayHoldingsResponseDto = {
      items: [
        { symbol: "AAPL", name: "Apple Inc.", instrumentsCount: 3 },
        { symbol: "NOVO-B.CO", name: "Novo Nordisk A/S", instrumentsCount: 2 },
      ],
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(knownDto),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useKnownXRayHoldings(), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instruments/xray-known-holdings",
      expect.any(Object),
    );
    expect(result.current.data?.items).toHaveLength(2);
  });

  it("useSaveManualXRayComposition guarda en /api/vehicles/:id/xray e invalida Cartera, Análisis y known holdings", async () => {
    const savedVehicleXRay: GetInstrumentXRayResponseDto = {
      ...SAMPLE_XRAY,
      scope: "vehicle",
      instrumentId: VEHICLE_ID,
      snapshot: {
        ...SAMPLE_XRAY.snapshot!,
        scope: "vehicle",
        instrumentId: VEHICLE_ID,
        targetId: VEHICLE_ID,
        compositionOrigin: "hybrid",
      },
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(savedVehicleXRay),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useSaveManualXRayComposition(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        scope: "vehicle",
        targetId: VEHICLE_ID,
        input: {
          topHoldings: [
            {
              symbol: "ASML",
              name: "ASML Holding N.V.",
              weightBps: 115,
              source: "manual",
            },
          ],
        },
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/vehicles/${VEHICLE_ID}/xray`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(
      queryClient.getQueryData(enrichmentKeys.xray("vehicle", VEHICLE_ID)),
    ).toEqual(savedVehicleXRay);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.vehicleXRayPrefix(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.analysisXRayPrefix(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.xrayOverlapPrefix("analysis"),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: portfolioKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.knownXRayHoldings(),
    });
  });

  it("useRefreshInstrumentXRay soporta scope=vehicle con resetManual e invalida cachés cruzadas", async () => {
    const refreshedVehicle: GetInstrumentXRayResponseDto = {
      ...SAMPLE_XRAY,
      scope: "vehicle",
      instrumentId: VEHICLE_ID,
      snapshot: {
        ...SAMPLE_XRAY.snapshot!,
        scope: "vehicle",
        instrumentId: VEHICLE_ID,
        targetId: VEHICLE_ID,
      },
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(refreshedVehicle),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useRefreshInstrumentXRay(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        scope: "vehicle",
        instrumentId: VEHICLE_ID,
        yahooTicker: "VWCE.DE",
        saveYahooTicker: true,
        resetManual: true,
      });
    });

    expect(
      queryClient.getQueryData(enrichmentKeys.xray("vehicle", VEHICLE_ID)),
    ).toEqual(refreshedVehicle);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: vehiclesKeys.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.analysisXRayPrefix(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: enrichmentKeys.xrayOverlapPrefix("analysis"),
    });
  });
});
