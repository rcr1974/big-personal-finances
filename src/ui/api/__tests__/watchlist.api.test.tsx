import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  UpsertAnnualReturnsByYearResponseDto,
  UpsertAnnualReturnsResponseDto,
} from "@/shared/contracts/instruments.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type {
  ListWatchlistInstrumentsResponseDto,
  WatchlistComparisonResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { useUpdateVehicle } from "@/ui/api/vehicles.api";
import {
  useCreateWatchlistInstrument,
  useDeleteWatchlistAnnualReturn,
  useDeleteWatchlistInstrument,
  useUpdateWatchlistInstrument,
  useUpsertWatchlistAnnualReturns,
  useUpsertWatchlistAnnualReturnsByYear,
  useWatchlistComparison,
  useWatchlistInstruments,
  watchlistKeys,
} from "@/ui/api/watchlist.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BENCHMARK_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";
const LINK_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_WATCHLIST_INSTRUMENT: WatchlistInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index",
  isin: "IE00BYX5NX33",
  ticker: "FMWI",
  morningstarId: "F00000X06T",
  type: "fund",
  assetManager: "Fidelity International",
  terBps: 12,
  benchmarkInstrumentId: BENCHMARK_ID,
  benchmarkInstrumentName: "MSCI World (EUR, Acumulación)",
  benchmarkLabel: null,
  linkedVehicleId: VEHICLE_ID,
  inPortfolio: true,
  matchedVehicleId: VEHICLE_ID,
  matchedVehicleName: "Fidelity Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  description: "Fondo indexado global.",
  notes: "Bajo TER",
  links: [
    {
      id: LINK_ID,
      provider: "morningstar",
      label: "Ficha Morningstar",
      url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
      sortOrder: 0,
    },
  ],
  tags: ["RV Global", "Bajo TER"],
  annualYearsCount: 2,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2025,
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-01-10T10:00:00.000Z",
};

const SAMPLE_LIST_RESPONSE: ListWatchlistInstrumentsResponseDto = {
  instruments: [SAMPLE_WATCHLIST_INSTRUMENT],
};

const SAMPLE_COMPARISON_RESPONSE: WatchlistComparisonResponseDto = {
  years: [2024, 2025],
  availableMinYear: 2001,
  availableMaxYear: 2025,
  onlyCommonYears: true,
  commonYearsCount: 2,
  availableTags: ["Bajo TER", "RV Global"],
  rows: [
    {
      instrument: SAMPLE_WATCHLIST_INSTRUMENT,
      cellsByYear: {
        "2024": {
          year: 2024,
          returnBps: 2641,
          origin: "explicit",
          source: "manual",
        },
        "2025": {
          year: 2025,
          returnBps: 662,
          origin: "explicit",
          source: "manual",
        },
      },
      base100ByYear: {
        "2024": 126.41,
        "2025": 134.78,
      },
      summary: {
        yearsWithData: 2,
        positiveYearsCount: 2,
        cagrBps: 1609,
        bestYear: { year: 2024, returnBps: 2641 },
        worstYear: { year: 2025, returnBps: 662 },
        positiveYearsRatio: 1,
      },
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
      queries: { retry: false },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("watchlist.api", () => {
  it("useWatchlistInstruments consulta GET /api/watchlist y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_LIST_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useWatchlistInstruments(), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/watchlist",
      expect.any(Object),
    );
    expect(result.current.data?.instruments).toHaveLength(1);
    expect(result.current.data?.instruments[0]?.morningstarId).toBe(
      "F00000X06T",
    );
  });

  it("useWatchlistComparison envía todos los query params de filtrado y valida la respuesta", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_COMPARISON_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () =>
        useWatchlistComparison({
          fromYear: 2024,
          toYear: 2025,
          onlyCommonYears: true,
          type: "fund",
          tag: "RV Global",
          portfolioFilter: "in_portfolio",
        }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/watchlist/comparison");
    expect(parsed.searchParams.get("fromYear")).toBe("2024");
    expect(parsed.searchParams.get("toYear")).toBe("2025");
    expect(parsed.searchParams.get("onlyCommonYears")).toBe("true");
    expect(parsed.searchParams.get("type")).toBe("fund");
    expect(parsed.searchParams.get("tag")).toBe("RV Global");
    expect(parsed.searchParams.get("portfolioFilter")).toBe("in_portfolio");
    expect(result.current.data?.availableTags).toEqual([
      "Bajo TER",
      "RV Global",
    ]);
  });

  it("CRUD de Watchlist (POST, PATCH, DELETE) invalida exclusivamente watchlistKeys.all", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(SAMPLE_WATCHLIST_INSTRUMENT, 201))
      .mockResolvedValueOnce(
        createJsonResponse({
          ...SAMPLE_WATCHLIST_INSTRUMENT,
          name: "Fidelity Renombrado",
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createHook = renderHook(() => useCreateWatchlistInstrument(), {
      wrapper: Wrapper,
    });
    const updateHook = renderHook(() => useUpdateWatchlistInstrument(), {
      wrapper: Wrapper,
    });
    const deleteHook = renderHook(() => useDeleteWatchlistInstrument(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await createHook.result.current.mutateAsync({
        name: "Fidelity MSCI World Index",
        type: "fund",
        terBps: 12,
        links: [],
        tags: ["RV Global"],
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/watchlist",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        id: FUND_ID,
        input: { name: "Fidelity Renombrado" },
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/watchlist/${FUND_ID}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await deleteHook.result.current.mutateAsync(FUND_ID);
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/watchlist/${FUND_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });
  });

  it("mutaciones anuales de Watchlist (upsert, batch por año, delete) invalidan solo watchlistKeys.all", async () => {
    const upsertRes: UpsertAnnualReturnsResponseDto = {
      instrumentId: FUND_ID,
      upsertedCount: 1,
      deletedCount: 0,
    };
    const batchRes: UpsertAnnualReturnsByYearResponseDto = {
      year: 2026,
      upsertedCount: 1,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(upsertRes))
      .mockResolvedValueOnce(createJsonResponse(batchRes))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const upsertHook = renderHook(() => useUpsertWatchlistAnnualReturns(), {
      wrapper: Wrapper,
    });
    const batchHook = renderHook(
      () => useUpsertWatchlistAnnualReturnsByYear(),
      { wrapper: Wrapper },
    );
    const deleteHook = renderHook(() => useDeleteWatchlistAnnualReturn(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await upsertHook.result.current.mutateAsync({
        instrumentId: FUND_ID,
        input: { entries: [{ year: 2025, returnBps: 662 }], deletions: [] },
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/watchlist/${FUND_ID}/annual-returns`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await batchHook.result.current.mutateAsync({
        year: 2026,
        entries: [{ instrumentId: FUND_ID, returnBps: 810 }],
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/watchlist/annual-returns/by-year",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await deleteHook.result.current.mutateAsync({
        instrumentId: FUND_ID,
        year: 2025,
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/watchlist/${FUND_ID}/annual-returns/2025`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });
  });

  it("actualizar un vehículo en vehicles.api también invalida watchlistKeys.all para refrescar inPortfolio", async () => {
    const vehicleResponse: VehicleDto = {
      id: VEHICLE_ID,
      name: "Fidelity Cartera Actualizado",
      isinOrTicker: "IE00BYX5NX33",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1000000,
      currentValueCents: 1200000,
      startMonth: "2026-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      hasHistory: false,
      archivedAt: null,
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-02-01T10:00:00.000Z",
    };

    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(vehicleResponse),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const vehicleHook = renderHook(() => useUpdateVehicle(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await vehicleHook.result.current.mutateAsync({
        id: VEHICLE_ID,
        input: { name: "Fidelity Cartera Actualizado" },
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });
  });
});
