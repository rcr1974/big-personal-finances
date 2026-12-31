import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AnalysisInstrumentDto,
  CreateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { buildSyncMarketFundSheetResponseFixture } from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";
import { useAnalysisPageActions } from "@/ui/features/analysis/useAnalysisPageActions";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";

function buildAnalysisInstrument(
  overrides?: Partial<AnalysisInstrumentDto>,
): AnalysisInstrumentDto {
  return {
    id: INSTRUMENT_ID,
    name: "Vanguard FTSE All-World",
    isinOrTicker: "IE00BK5BQT80",
    yahooTicker: "VWCE.DE",
    type: "etf",
    linkedVehicleId: VEHICLE_ID,
    linkedVehicleName: "Vanguard Cartera",
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 0,
    monthlyRecordsCount: 0,
    firstYear: null,
    lastYear: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function buildCreateInput(
  yahooTicker: string | null,
): CreateAnalysisInstrumentInput {
  return {
    name: "Vanguard FTSE All-World",
    isinOrTicker: "IE00BK5BQT80",
    yahooTicker,
    type: "etf",
    linkedVehicleId: VEHICLE_ID,
    notes: null,
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useAnalysisPageActions — Policy 2.B background fund sheet sync", () => {
  it("dispara POST /api/market-data/yahoo/fund-sheet/sync al crear un instrumento con yahooTicker", async () => {
    const syncBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/instruments" && init?.method === "POST") {
        return createJsonResponse(buildAnalysisInstrument(), 201);
      }
      if (
        url.pathname === "/api/market-data/yahoo/fund-sheet/sync" &&
        init?.method === "POST"
      ) {
        syncBodies.push(
          JSON.parse(String(init.body)) as Record<string, unknown>,
        );
        return createJsonResponse(
          buildSyncMarketFundSheetResponseFixture("VWCE.DE"),
        );
      }
      return createJsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(
      () =>
        useAnalysisPageActions({
          allRows: [],
          availableMaxYear: 2026,
        }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("VWCE.DE"));
    });

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
      ]);
    });
  });

  it("dispara sync en segundo plano al cambiar yahooTicker en edición y lo omite si no cambia", async () => {
    const syncBodies: Array<Record<string, unknown>> = [];
    let nextTicker = "VWCE.DE";

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), "http://localhost");
      if (
        url.pathname === `/api/instruments/${INSTRUMENT_ID}` &&
        init?.method === "PATCH"
      ) {
        return createJsonResponse(
          buildAnalysisInstrument({ yahooTicker: nextTicker }),
        );
      }
      if (
        url.pathname === "/api/market-data/yahoo/fund-sheet/sync" &&
        init?.method === "POST"
      ) {
        syncBodies.push(
          JSON.parse(String(init.body)) as Record<string, unknown>,
        );
        return createJsonResponse(
          buildSyncMarketFundSheetResponseFixture(nextTicker),
        );
      }
      return createJsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);

    const existing = buildAnalysisInstrument({ yahooTicker: "VWCE.DE" });
    const { result } = renderHook(
      () =>
        useAnalysisPageActions({
          allRows: [],
          availableMaxYear: 2026,
        }),
      { wrapper: createWrapper() },
    );

    // 1. Sin cambio de ticker -> no dispara sync
    act(() => {
      result.current.handleOpenEditInstrument(existing);
    });
    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("VWCE.DE"));
    });
    expect(syncBodies).toHaveLength(0);

    // 2. Cambio de ticker -> dispara sync
    nextTicker = "VUSA.AS";
    act(() => {
      result.current.handleOpenEditInstrument(existing);
    });
    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("VUSA.AS"));
    });

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VUSA.AS", forceRefresh: false },
      ]);
    });
  });
});
