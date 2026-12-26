import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreviewWatchlistYahooProfileResponseDto } from "@/shared/contracts/profile-enrichment.contract";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { usePreviewWatchlistYahooProfile } from "@/ui/api/market-data.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_PREVIEW: PreviewWatchlistYahooProfileResponseDto = {
  yahooTicker: "VWCE.DE",
  shortName: "Vanguard FTSE All-World UCITS ETF",
  currency: "EUR",
  availableCount: 4,
  totalCount: 6,
  fields: [
    {
      key: "assetManager",
      label: "Gestora",
      currentDisplay: "Vanguard Group",
      yahooDisplay: "Vanguard",
      status: "conflict",
      selectable: true,
      defaultSelected: false,
    },
    {
      key: "category",
      label: "Categoría",
      currentDisplay: null,
      yahooDisplay: "RV Global Cap. Grande Blend",
      status: "new",
      selectable: true,
      defaultSelected: true,
    },
    {
      key: "terBps",
      label: "TER anual",
      currentDisplay: null,
      yahooDisplay: "0,22%",
      status: "new",
      selectable: true,
      defaultSelected: true,
    },
    {
      key: "aum",
      label: "Patrimonio (AUM)",
      currentDisplay: null,
      yahooDisplay: "29.450 M€",
      status: "new",
      selectable: true,
      defaultSelected: true,
    },
    {
      key: "dividendYieldBps",
      label: "Rentabilidad por dividendo",
      currentDisplay: null,
      yahooDisplay: null,
      status: "unavailable",
      selectable: false,
      defaultSelected: false,
    },
    {
      key: "description",
      label: "Descripción",
      currentDisplay: "ETF global",
      yahooDisplay: "El fondo busca replicar el índice FTSE All-World.",
      status: "conflict",
      selectable: true,
      defaultSelected: false,
    },
  ],
  proposedPatch: {
    assetManager: "Vanguard",
    category: "RV Global Cap. Grande Blend",
    terBps: 22,
    aumMillions: 29450,
    aumCurrency: "EUR",
    dividendYieldBps: null,
    description: "El fondo busca replicar el índice FTSE All-World.",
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

describe("market-data.api", () => {
  it("usePreviewWatchlistYahooProfile invoca POST /api/market-data/yahoo/profile/preview sin invalidar cachés", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_PREVIEW),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => usePreviewWatchlistYahooProfile(), {
      wrapper: Wrapper,
    });

    let response: PreviewWatchlistYahooProfileResponseDto | undefined;
    await act(async () => {
      response = await result.current.mutateAsync({
        yahooTicker: "VWCE.DE",
      });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/yahoo/profile/preview",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ yahooTicker: "VWCE.DE" }),
      }),
    );
    expect(response?.availableCount).toBe(4);
    expect(response?.proposedPatch.aumMillions).toBe(29450);
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: watchlistKeys.all,
    });
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
