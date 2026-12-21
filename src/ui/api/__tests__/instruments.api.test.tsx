import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AnalysisInstrumentDto,
  InstrumentComparisonResponseDto,
  ListAnalysisInstrumentsResponseDto,
  UpsertAnnualReturnsByYearResponseDto,
  UpsertAnnualReturnsResponseDto,
} from "@/shared/contracts/instruments.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import {
  instrumentsKeys,
  useAnalysisInstruments,
  useCreateAnalysisInstrument,
  useDeleteAnalysisInstrument,
  useDeleteAnnualReturn,
  useInstrumentComparison,
  useUpdateAnalysisInstrument,
  useUpsertAnnualReturns,
  useUpsertAnnualReturnsByYear,
} from "@/ui/api/instruments.api";
import { useUpdateVehicle } from "@/ui/api/vehicles.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BENCHMARK_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";

const SAMPLE_INSTRUMENT: AnalysisInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index",
  isinOrTicker: "IE00BYX5NX33",
  type: "fund",
  linkedVehicleId: VEHICLE_ID,
  linkedVehicleName: "Fidelity World Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  notes: "Fondo principal",
  annualYearsCount: 2,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2025,
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-01-10T10:00:00.000Z",
};

const SAMPLE_LIST_RESPONSE: ListAnalysisInstrumentsResponseDto = {
  instruments: [SAMPLE_INSTRUMENT],
};

const SAMPLE_COMPARISON_RESPONSE: InstrumentComparisonResponseDto = {
  years: [2024, 2025],
  availableMinYear: 2001,
  availableMaxYear: 2025,
  onlyCommonYears: true,
  commonYearsCount: 2,
  rows: [
    {
      instrument: {
        ...SAMPLE_INSTRUMENT,
        id: BENCHMARK_ID,
        name: "MSCI World (EUR, Acumulación)",
        isinOrTicker: "NDDUWI · Índice neto EUR",
        type: "index",
        linkedVehicleId: null,
        linkedVehicleName: null,
        benchmarkKey: "msci_world_eur",
        isBenchmark: true,
      },
      cellsByYear: {
        "2024": {
          year: 2024,
          returnBps: 2660,
          origin: "explicit",
          source: "system_seed",
        },
        "2025": {
          year: 2025,
          returnBps: 677,
          origin: "explicit",
          source: "system_seed",
        },
      },
      base100ByYear: {
        "2024": 126.6,
        "2025": 135.17,
      },
      summary: {
        yearsWithData: 2,
        cagrBps: 1626,
        bestYear: { year: 2024, returnBps: 2660 },
        worstYear: { year: 2025, returnBps: 677 },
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

describe("instruments.api", () => {
  it("useAnalysisInstruments consulta GET /api/instruments y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_LIST_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAnalysisInstruments(), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instruments",
      expect.any(Object),
    );
    expect(result.current.data?.instruments).toHaveLength(1);
    expect(result.current.data?.instruments[0]?.name).toBe(
      "Fidelity MSCI World Index",
    );
  });

  it("useInstrumentComparison construye query params (fromYear, toYear, onlyCommonYears) y valida respuesta", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_COMPARISON_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () =>
        useInstrumentComparison({
          fromYear: 2024,
          toYear: 2025,
          onlyCommonYears: true,
        }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    const parsed = new URL(calledUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/instruments/comparison");
    expect(parsed.searchParams.get("fromYear")).toBe("2024");
    expect(parsed.searchParams.get("toYear")).toBe("2025");
    expect(parsed.searchParams.get("onlyCommonYears")).toBe("true");
    expect(result.current.data?.rows).toHaveLength(1);
  });

  it("CRUD de instrumentos (POST, PATCH, DELETE) invalida solo instrumentsKeys.all", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(SAMPLE_INSTRUMENT, 201))
      .mockResolvedValueOnce(
        createJsonResponse({ ...SAMPLE_INSTRUMENT, name: "Fidelity World" }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createHook = renderHook(() => useCreateAnalysisInstrument(), {
      wrapper: Wrapper,
    });
    const updateHook = renderHook(() => useUpdateAnalysisInstrument(), {
      wrapper: Wrapper,
    });
    const deleteHook = renderHook(() => useDeleteAnalysisInstrument(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await createHook.result.current.mutateAsync({
        name: "Fidelity MSCI World Index",
        isinOrTicker: "IE00BYX5NX33",
        type: "fund",
        linkedVehicleId: VEHICLE_ID,
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/instruments",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        id: FUND_ID,
        input: { name: "Fidelity World" },
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/instruments/${FUND_ID}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await deleteHook.result.current.mutateAsync(FUND_ID);
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/instruments/${FUND_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });
  });

  it("mutaciones anuales (upsert individual, batch por año y delete anual) invalidan solo instrumentsKeys.all", async () => {
    const upsertResponse: UpsertAnnualReturnsResponseDto = {
      instrumentId: FUND_ID,
      upsertedCount: 1,
      deletedCount: 1,
    };
    const batchResponse: UpsertAnnualReturnsByYearResponseDto = {
      year: 2026,
      upsertedCount: 2,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse(upsertResponse))
      .mockResolvedValueOnce(createJsonResponse(batchResponse))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const upsertHook = renderHook(() => useUpsertAnnualReturns(), {
      wrapper: Wrapper,
    });
    const batchHook = renderHook(() => useUpsertAnnualReturnsByYear(), {
      wrapper: Wrapper,
    });
    const deleteYearHook = renderHook(() => useDeleteAnnualReturn(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await upsertHook.result.current.mutateAsync({
        instrumentId: FUND_ID,
        input: {
          entries: [{ year: 2025, returnBps: 662 }],
          deletions: [2024],
        },
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/instruments/${FUND_ID}/annual-returns`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await batchHook.result.current.mutateAsync({
        year: 2026,
        entries: [
          { instrumentId: BENCHMARK_ID, returnBps: 850 },
          { instrumentId: FUND_ID, returnBps: 840 },
        ],
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/instruments/annual-returns/by-year",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await deleteYearHook.result.current.mutateAsync({
        instrumentId: FUND_ID,
        year: 2025,
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/instruments/${FUND_ID}/annual-returns/2025`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });
  });

  it("actualizar un vehículo en vehicles.api también invalida instrumentsKeys.all para refrescar linkedVehicleName", async () => {
    const vehicleResponse: VehicleDto = {
      id: VEHICLE_ID,
      name: "Fidelity World Renombrado",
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
        input: { name: "Fidelity World Renombrado" },
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });
  });
});
