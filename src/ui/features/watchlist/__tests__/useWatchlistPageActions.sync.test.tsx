import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { buildSyncMarketFundSheetResponseFixture } from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";
import { useWatchlistPageActions } from "@/ui/features/watchlist/useWatchlistPageActions";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "22222222-2222-4222-8222-222222222222";

function buildWatchlistInstrument(
  overrides?: Partial<WatchlistInstrumentDto>,
): WatchlistInstrumentDto {
  return {
    id: INSTRUMENT_ID,
    name: "Vanguard FTSE All-World",
    isin: "IE00BK5BQT80",
    ticker: "VWCE",
    yahooTicker: "VWCE.DE",
    morningstarId: null,
    type: "etf",
    assetManager: "Vanguard",
    category: null,
    aumMillions: null,
    aumCurrency: null,
    dividendYieldBps: null,
    terBps: 22,
    benchmarkInstrumentId: null,
    benchmarkInstrumentName: null,
    benchmarkLabel: null,
    linkedVehicleId: null,
    inPortfolio: false,
    matchedVehicleId: null,
    matchedVehicleName: null,
    benchmarkKey: null,
    isBenchmark: false,
    description: null,
    notes: null,
    links: [],
    tags: [],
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
): CreateWatchlistInstrumentInput {
  return {
    name: "Vanguard FTSE All-World",
    isin: "IE00BK5BQT80",
    ticker: "VWCE",
    yahooTicker,
    morningstarId: null,
    type: "etf",
    assetManager: "Vanguard",
    category: null,
    aumMillions: null,
    aumCurrency: null,
    dividendYieldBps: null,
    terBps: 22,
    benchmarkInstrumentId: null,
    benchmarkLabel: null,
    linkedVehicleId: null,
    description: null,
    notes: null,
    links: [],
    tags: [],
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

describe("useWatchlistPageActions — Policy 2.B background fund sheet sync", () => {
  it("dispara POST /api/market-data/yahoo/fund-sheet/sync al crear un instrumento con yahooTicker", async () => {
    const syncBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/watchlist" && init?.method === "POST") {
        return createJsonResponse(buildWatchlistInstrument(), 201);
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
        useWatchlistPageActions({
          allRows: [],
          allInstruments: [],
          availableMaxYear: 2026,
        }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("vwce.de"));
    });

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
      ]);
    });
  });

  it("dispara sync en segundo plano solo si cambia yahooTicker al editar y no si se mantiene igual", async () => {
    const syncBodies: Array<Record<string, unknown>> = [];
    let nextTicker = "VWCE.DE";

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), "http://localhost");
      if (
        url.pathname === `/api/watchlist/${INSTRUMENT_ID}` &&
        init?.method === "PATCH"
      ) {
        return createJsonResponse(
          buildWatchlistInstrument({ yahooTicker: nextTicker }),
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
      return createJsonResponse({
        years: [],
        availableMinYear: null,
        availableMaxYear: null,
        onlyCommonYears: false,
        commonYearsCount: 0,
        availableTags: [],
        rows: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const existing = buildWatchlistInstrument({ yahooTicker: "VWCE.DE" });
    const { result } = renderHook(
      () =>
        useWatchlistPageActions({
          allRows: [],
          allInstruments: [existing],
          availableMaxYear: 2026,
        }),
      { wrapper: createWrapper() },
    );

    // 1. Edición manteniendo el mismo ticker -> no dispara sync
    act(() => {
      result.current.handleOpenEditInstrument(existing);
    });
    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("VWCE.DE"));
    });
    expect(syncBodies).toHaveLength(0);

    // 2. Edición cambiando a IWDA.AS -> dispara sync
    nextTicker = "IWDA.AS";
    act(() => {
      result.current.handleOpenEditInstrument(existing);
    });
    await act(async () => {
      await result.current.handleSubmitInstrument(buildCreateInput("IWDA.AS"));
    });

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "IWDA.AS", forceRefresh: false },
      ]);
    });
  });
});
