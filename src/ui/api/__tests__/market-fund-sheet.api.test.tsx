import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetMarketFundSheetResponseDto,
  MarketFundSheetDto,
  SyncMarketFundSheetResponseDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import { enrichmentKeys } from "@/ui/api/enrichment.api";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import {
  marketFundSheetKeys,
  normalizeMarketFundSheetTicker,
  resetMarketFundSheetSyncStateForTests,
  useBackgroundFundSheetSync,
  useIsMarketFundSheetSyncing,
  useMarketFundSheet,
  useMarketFundSheetBackgroundError,
  useSyncMarketFundSheet,
} from "@/ui/api/market-fund-sheet.api";
import { portfolioKeys } from "@/ui/api/portfolio.api";
import { vehiclesKeys } from "@/ui/api/vehicles.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

vi.mock("sonner", () => ({
  toast: {
    loading: vi.fn(() => "toast-id"),
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

afterEach(() => {
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SHEET_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_SHEET: MarketFundSheetDto = {
  id: SHEET_ID,
  yahooTicker: "VWCE.DE",
  shortName: "Vanguard FTSE All-World UCITS ETF",
  currency: "EUR",
  exchangeName: "XETRA",
  legalType: "Exchange Traded Fund",
  fundInceptionDate: "2019-07-23",
  assetManager: "Vanguard",
  category: "Global Large-Cap Blend Equity",
  terBps: 22,
  categoryTerBps: 68,
  aumMillions: 24500,
  aumCurrency: "EUR",
  dividendYieldBps: 0,
  annualHoldingsTurnoverBps: 400,
  managerName: "Vanguard Equity Index Group",
  managerStartDate: "2019-07-23",
  description: "Fondo indexado global.",
  morningstarOverallRating: 5,
  morningstarReturnRating: 4,
  morningstarRiskRating: 3,
  lastPriceText: "132.45",
  lastPriceDate: "2026-12-20",
  fiftyTwoWeekLowText: "108.20",
  fiftyTwoWeekHighText: "135.80",
  fiftyDayAvgText: "129.10",
  twoHundredDayAvgText: "122.40",
  averageVolume: 185000,
  trailingReturns: null,
  performanceOverview: null,
  riskStats: [],
  equityMetrics: null,
  bondMetrics: null,
  quarterlyReturns: [],
  syncStatus: "ready",
  syncError: null,
  fetchedAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

const SAMPLE_GET_RESPONSE: GetMarketFundSheetResponseDto = {
  exists: true,
  yahooTicker: "VWCE.DE",
  sheet: SAMPLE_SHEET,
  monthlyQuotes: [],
  yearRows: [],
  coverageSummary: {
    monthlyQuotesCount: 0,
    firstYearMonth: null,
    lastYearMonth: null,
    yearsCount: 0,
    hasPerformance: false,
    hasRiskStats: false,
    hasEquityMetrics: false,
    hasBondMetrics: false,
  },
  linkedEntities: {
    vehicles: [],
    analysisInstruments: [],
    watchlistInstruments: [],
  },
};

const SAMPLE_SYNC_RESPONSE: SyncMarketFundSheetResponseDto = {
  reusedCache: false,
  warnings: [],
  sheet: SAMPLE_SHEET,
  monthlyQuotesCount: 60,
  propagated: {
    xrayTargetsUpdated: 1,
    dividendTargetsUpdated: 1,
    analysisInstrumentsUpdated: 1,
    watchlistInstrumentsUpdated: 1,
  },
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

describe("market-fund-sheet.api", () => {
  it("normalizeMarketFundSheetTicker normaliza espacios y mayúsculas", () => {
    expect(normalizeMarketFundSheetTicker("  vwce.de  ")).toBe("VWCE.DE");
    expect(normalizeMarketFundSheetTicker(null)).toBe("");
    expect(normalizeMarketFundSheetTicker(undefined)).toBe("");
  });

  it("useMarketFundSheet respeta ticker vacío/enabled=false y consulta GET /api/market-data/fund-sheet/:ticker", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_GET_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    renderHook(() => useMarketFundSheet(null), { wrapper: Wrapper });
    renderHook(() => useMarketFundSheet("VWCE.DE", { enabled: false }), {
      wrapper: Wrapper,
    });
    expect(fetchMock).not.toHaveBeenCalled();

    const { result } = renderHook(() => useMarketFundSheet(" vwce.de "), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/fund-sheet/VWCE.DE",
      expect.any(Object),
    );
    expect(result.current.data?.sheet?.shortName).toBe(
      "Vanguard FTSE All-World UCITS ETF",
    );
  });

  it("useSyncMarketFundSheet sincroniza e invalida market-fund-sheet, xray, dividends, instruments, watchlist, vehicles y portfolio", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_SYNC_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useSyncMarketFundSheet(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        yahooTicker: "vwce.de",
        forceRefresh: true,
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/yahoo/fund-sheet/sync",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ yahooTicker: "VWCE.DE", forceRefresh: true }),
      }),
    );

    const invalidatedKeys = invalidateSpy.mock.calls.map(
      (call) => call[0]?.queryKey,
    );
    expect(invalidatedKeys).toContainEqual(
      marketFundSheetKeys.byTicker("VWCE.DE"),
    );
    expect(invalidatedKeys).toContainEqual(enrichmentKeys.vehicleXRayPrefix());
    expect(invalidatedKeys).toContainEqual(enrichmentKeys.analysisXRayPrefix());
    expect(invalidatedKeys).toContainEqual(
      enrichmentKeys.xrayOverlapPrefix("analysis"),
    );
    expect(invalidatedKeys).toContainEqual(
      enrichmentKeys.xrayOverlapPrefix("watchlist"),
    );
    expect(invalidatedKeys).toContainEqual(enrichmentKeys.knownXRayHoldings());
    expect(invalidatedKeys).toContainEqual([...instrumentsKeys.all, "dividends"]);
    expect(invalidatedKeys).toContainEqual([...watchlistKeys.all, "dividends"]);
    expect(invalidatedKeys).toContainEqual(instrumentsKeys.all);
    expect(invalidatedKeys).toContainEqual(watchlistKeys.all);
    expect(invalidatedKeys).toContainEqual(vehiclesKeys.all);
    expect(invalidatedKeys).toContainEqual(portfolioKeys.all);
  });

  it("useBackgroundFundSheetSync deduplica llamadas concurrentes por ticker y expone estado syncing en vivo", async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        bg: useBackgroundFundSheetSync(),
        isSyncing: useIsMarketFundSheetSyncing("VWCE.DE"),
      }),
      { wrapper: Wrapper },
    );

    expect(result.current.isSyncing).toBe(false);

    let p1!: Promise<SyncMarketFundSheetResponseDto | null>;
    let p2!: Promise<SyncMarketFundSheetResponseDto | null>;

    act(() => {
      p1 = result.current.bg.triggerBackgroundSync({
        yahooTicker: "vwce.de",
        silentToast: true,
      });
      p2 = result.current.bg.triggerBackgroundSync({
        yahooTicker: "VWCE.DE",
        silentToast: true,
      });
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.isSyncing).toBe(true);
    expect(result.current.bg.isTickerSyncing("vwce.de")).toBe(true);

    await act(async () => {
      resolveFetch(createJsonResponse(SAMPLE_SYNC_RESPONSE));
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1?.sheet.yahooTicker).toBe("VWCE.DE");
      expect(r2?.sheet.yahooTicker).toBe("VWCE.DE");
    });

    expect(result.current.isSyncing).toBe(false);
    expect(result.current.bg.isTickerSyncing("VWCE.DE")).toBe(false);
  });

  it("useBackgroundFundSheetSync omite llamadas si el ticker está vacío o no cambió al editar", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_SYNC_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useBackgroundFundSheetSync(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const emptyRes = await result.current.triggerBackgroundSync({
        yahooTicker: "   ",
      });
      const unchangedRes = await result.current.triggerBackgroundSync({
        yahooTicker: "vwce.de",
        previousYahooTicker: "VWCE.DE",
      });
      expect(emptyRes).toBeNull();
      expect(unchangedRes).toBeNull();
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("useBackgroundFundSheetSync captura errores sin rechazo no controlado y registra el mensaje", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(
        {
          code: "EXTERNAL_MARKET_DATA_ERROR",
          message: "Yahoo Finance ha limitado temporalmente las peticiones.",
        },
        429,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(
      () => ({
        bg: useBackgroundFundSheetSync(),
        isSyncing: useIsMarketFundSheetSyncing("VWCE.DE"),
        bgError: useMarketFundSheetBackgroundError("VWCE.DE"),
      }),
      { wrapper: Wrapper },
    );

    await act(async () => {
      const response = await result.current.bg.triggerBackgroundSync({
        yahooTicker: "VWCE.DE",
        silentToast: true,
      });
      expect(response).toBeNull();
    });

    expect(result.current.isSyncing).toBe(false);
    expect(result.current.bgError).toBe(
      "Yahoo Finance ha limitado temporalmente las peticiones.",
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: marketFundSheetKeys.byTicker("VWCE.DE"),
    });
  });
});
