import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetInstrumentDividendsResponseDto } from "@/shared/contracts/dividends.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { HistoricalDetailViewTabsShell } from "@/ui/components/domain/historical/quantitative/HistoricalDetailViewTabsShell";
import { buildMarketFundSheetResponseFixture } from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INSTRUMENT_ID = "11111111-1111-4111-8111-111111111111";
const SNAPSHOT_ID = "22222222-2222-4222-8222-222222222222";

function buildXRayResponse(
  scope: "analysis" | "watchlist",
): GetInstrumentXRayResponseDto {
  return {
    scope,
    instrumentId: INSTRUMENT_ID,
    instrumentName: "Vanguard FTSE All-World UCITS ETF",
    yahooTicker: "VWCE.DE",
    snapshot: {
      id: SNAPSHOT_ID,
      scope,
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
}

function buildDividendsResponse(
  scope: "analysis" | "watchlist",
): GetInstrumentDividendsResponseDto {
  return {
    scope,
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
    splits: [],
  };
}

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("HistoricalDetailViewTabsShell (5 pestañas lazy)", () => {
  it("renderiza las 5 pestañas y carga X-Ray, Dividendos y Ficha de mercado solo al activarlos en /analysis/:id", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/xray")) {
        return createJsonResponse(buildXRayResponse("analysis"));
      }
      if (url.endsWith("/dividends")) {
        return createJsonResponse(buildDividendsResponse("analysis"));
      }
      return createJsonResponse({}, );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <HistoricalDetailViewTabsShell
        scope="analysis"
        instrumentId={INSTRUMENT_ID}
        isin="IE00BK5BQT80"
        summary={undefined}
        availableYears={[]}
        selectedYear={null}
        selectedYearSeries={[]}
        yearRows={[]}
        isHistoryLoading={false}
        onSelectYear={vi.fn()}
        onEditYear={vi.fn()}
        onImportCsv={vi.fn()}
        onImportYahoo={vi.fn()}
      />,
    );

    const historyTab = screen.getByRole("tab", {
      name: "Histórico y matriz mensual",
    });
    const quantTab = screen.getByRole("tab", { name: "Análisis cuantitativo" });
    const xrayTab = screen.getByRole("tab", { name: "Radiografía (X-Ray)" });
    const dividendsTab = screen.getByRole("tab", {
      name: "Dividendos y splits",
    });

    expect(historyTab).toHaveAttribute("aria-selected", "true");
    expect(quantTab).toHaveAttribute("aria-selected", "false");
    expect(xrayTab).toHaveAttribute("aria-selected", "false");
    expect(dividendsTab).toHaveAttribute("aria-selected", "false");
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(xrayTab);
    expect(xrayTab).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(screen.getByText("Cobertura completa")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/instruments/${INSTRUMENT_ID}/xray`,
      expect.any(Object),
    );

    await user.click(dividendsTab);
    expect(dividendsTab).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(screen.getByText("Divisa: EUR")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/instruments/${INSTRUMENT_ID}/dividends`,
      expect.any(Object),
    );
  });

  it("resuelve endpoints de /api/watchlist/:id al activar X-Ray y Dividendos en /watchlist/:id", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/xray")) {
        return createJsonResponse(buildXRayResponse("watchlist"));
      }
      return createJsonResponse(buildDividendsResponse("watchlist"));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <HistoricalDetailViewTabsShell
        scope="watchlist"
        instrumentId={INSTRUMENT_ID}
        isin="IE00B8GKDB10"
        summary={undefined}
        availableYears={[]}
        selectedYear={null}
        selectedYearSeries={[]}
        yearRows={[]}
        isHistoryLoading={false}
        onSelectYear={vi.fn()}
        onEditYear={vi.fn()}
        onImportCsv={vi.fn()}
        onImportYahoo={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "Radiografía (X-Ray)" }));
    await waitFor(() =>
      expect(screen.getByText("Reparto por clase de activo")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/watchlist/${INSTRUMENT_ID}/xray`,
      expect.any(Object),
    );

    await user.click(screen.getByRole("tab", { name: "Dividendos y splits" }));
    await waitFor(() =>
      expect(screen.getByText("Resumen anual de dividendos")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/watchlist/${INSTRUMENT_ID}/dividends`,
      expect.any(Object),
    );
  });

  it("muestra la pestaña Ficha de mercado sin duplicar el histórico mensual y manteniendo el botón Actualizar desde Yahoo Finance", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/market-data/fund-sheet/VWCE.DE")) {
        return createJsonResponse(buildMarketFundSheetResponseFixture("VWCE.DE"));
      }
      return createJsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <HistoricalDetailViewTabsShell
        scope="watchlist"
        instrumentId={INSTRUMENT_ID}
        isin="IE00BK5BQT80"
        yahooTicker="VWCE.DE"
        instrumentName="Vanguard FTSE All-World UCITS ETF"
        summary={undefined}
        availableYears={[]}
        selectedYear={null}
        selectedYearSeries={[]}
        yearRows={[]}
        isHistoryLoading={false}
        onSelectYear={vi.fn()}
        onEditYear={vi.fn()}
        onImportCsv={vi.fn()}
        onImportYahoo={vi.fn()}
      />,
    );

    const marketSheetTab = screen.getByRole("tab", {
      name: "Ficha de mercado",
    });
    expect(marketSheetTab).toHaveAttribute("aria-selected", "false");
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(marketSheetTab);
    expect(marketSheetTab).toHaveAttribute("aria-selected", "true");

    expect(
      await screen.findByRole("button", {
        name: /Actualizar desde Yahoo Finance/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Actualizado")).toBeInTheDocument();
    expect(screen.getByText("Morningstar")).toBeInTheDocument();
    expect(screen.getByText(/Vanguard Equity Index Group/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Valoración y múltiplos de renta variable/i),
    ).toBeInTheDocument();
    // Evita duplicar el histórico mensual que ya tiene su propia pestaña
    expect(
      screen.queryByText("Histórico mensual de mercado"),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/market-data/fund-sheet/VWCE.DE",
      expect.any(Object),
    );
  });

  it("muestra estado vacío guiado con CTA de edición en Ficha de mercado cuando no hay yahooTicker", async () => {
    const user = userEvent.setup();
    const onEditTicker = vi.fn();

    renderWithQueryClient(
      <HistoricalDetailViewTabsShell
        scope="analysis"
        instrumentId={INSTRUMENT_ID}
        isin="IE00BK5BQT80"
        yahooTicker={null}
        instrumentName="Fondo sin ticker"
        summary={undefined}
        availableYears={[]}
        selectedYear={null}
        selectedYearSeries={[]}
        yearRows={[]}
        isHistoryLoading={false}
        onSelectYear={vi.fn()}
        onEditYear={vi.fn()}
        onImportCsv={vi.fn()}
        onImportYahoo={vi.fn()}
        onEditTicker={onEditTicker}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "Ficha de mercado" }));
    const editBtn = await screen.findByRole("button", {
      name: /Añadir ticker Yahoo/i,
    });
    await user.click(editBtn);
    expect(onEditTicker).toHaveBeenCalledTimes(1);
  });
});
