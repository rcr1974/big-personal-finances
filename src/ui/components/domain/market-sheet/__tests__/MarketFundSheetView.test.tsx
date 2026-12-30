import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstrumentDetailYearRowDto } from "@/shared/contracts/instruments.contract";
import type {
  GetMarketFundSheetResponseDto,
  MarketFundSheetDto,
  SyncMarketFundSheetResponseDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { MarketFundSheetView } from "@/ui/components/domain/market-sheet/MarketFundSheetView";

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="recharts-responsive">{children}</div>
    ),
  };
});

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SHEET_ID = "11111111-1111-4111-8111-111111111111";
const TARGET_ID = "22222222-2222-4222-8222-222222222222";

function buildSampleYearRow(year: number): InstrumentDetailYearRowDto {
  return {
    year,
    months: Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      return {
        month,
        yearMonth: `${year}-${String(month).padStart(2, "0")}`,
        closePrice: month === 1 ? "120.50" : month === 2 ? "124.10" : null,
        storedReturnBps: month === 1 ? 210 : month === 2 ? 299 : null,
        effectiveReturnBps: month === 1 ? 210 : month === 2 ? 299 : null,
        returnOrigin: month <= 2 ? "stored" : "missing",
        source: month <= 2 ? "yahoo_finance" : null,
      };
    }),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: 515,
    annualOrigin: "computed_monthly",
    monthsWithReturnCount: 2,
  };
}

const EQUITY_SHEET: MarketFundSheetDto = {
  id: SHEET_ID,
  yahooTicker: "SPY",
  shortName: "SPDR S&P 500 ETF Trust",
  currency: "USD",
  exchangeName: "NYSE Arca",
  legalType: "Exchange Traded Fund",
  fundInceptionDate: "1993-01-22",
  assetManager: "State Street Global Advisors",
  category: "Large Blend",
  terBps: 9,
  categoryTerBps: 75,
  aumMillions: 520000,
  aumCurrency: "USD",
  dividendYieldBps: 132,
  annualHoldingsTurnoverBps: 300,
  managerName: "SSGA Index Team",
  managerStartDate: "2010-05-01",
  description:
    "Replica el índice S&P 500 de renta variable estadounidense de gran capitalización con liquidez institucional y costes reducidos. ".repeat(
      4,
    ),
  morningstarOverallRating: 5,
  morningstarReturnRating: 5,
  morningstarRiskRating: 3,
  lastPriceText: "580.25",
  lastPriceDate: "2026-12-20",
  fiftyTwoWeekLowText: "480.00",
  fiftyTwoWeekHighText: "600.00",
  fiftyDayAvgText: "565.10",
  twoHundredDayAvgText: "530.40",
  averageVolume: 48200000,
  trailingReturns: {
    fund: {
      ytdBps: 1840,
      oneMonthBps: 215,
      threeMonthBps: 540,
      oneYearBps: 2420,
      threeYearBps: 1120,
      fiveYearBps: 1450,
      tenYearBps: 1290,
      lastBullMktBps: 3100,
      lastBearMktBps: -1820,
    },
    category: {
      ytdBps: 1610,
      oneMonthBps: 180,
      threeMonthBps: 490,
      oneYearBps: 2100,
      threeYearBps: 980,
      fiveYearBps: 1280,
      tenYearBps: 1110,
      lastBullMktBps: 2800,
      lastBearMktBps: -1950,
    },
    rankInCategory: {
      ytd: 14,
      oneMonth: 22,
      threeMonth: 19,
      oneYear: 12,
      threeYear: 18,
      fiveYear: 15,
      tenYear: 11,
    },
  },
  performanceOverview: {
    numYearsUp: 24,
    numYearsDown: 7,
    bestOneYrBps: 3240,
    worstOneYrBps: -3700,
    bestThreeYrBps: 2610,
    worstThreeYrBps: -1450,
  },
  riskStats: [
    {
      period: "3y",
      alphaBps: 120,
      categoryAlphaBps: -40,
      betaHundredths: 100,
      categoryBetaHundredths: 98,
      rSquaredBps: 9980,
      categoryRSquaredBps: 9420,
      stdDevBps: 1640,
      categoryStdDevBps: 1710,
      sharpeHundredths: 85,
      categorySharpeHundredths: 62,
      treynorHundredths: 1240,
      categoryTreynorHundredths: 980,
      meanAnnualReturnBps: 1120,
      categoryMeanAnnualReturnBps: 980,
    },
    {
      period: "5y",
      alphaBps: 155,
      categoryAlphaBps: -25,
      betaHundredths: 101,
      categoryBetaHundredths: 99,
      rSquaredBps: 9990,
      categoryRSquaredBps: 9510,
      stdDevBps: 1780,
      categoryStdDevBps: 1820,
      sharpeHundredths: -35,
      categorySharpeHundredths: -50,
      treynorHundredths: 1410,
      categoryTreynorHundredths: 1150,
      meanAnnualReturnBps: 1450,
      categoryMeanAnnualReturnBps: 1280,
    },
  ],
  equityMetrics: {
    medianMarketCapMillions: 215000,
    categoryMedianMarketCapMillions: 180000,
    peHundredths: 2340,
    categoryPeHundredths: 2110,
    pbHundredths: 445,
    categoryPbHundredths: 380,
    psHundredths: 295,
    categoryPsHundredths: 240,
    pcfHundredths: 1720,
    categoryPcfHundredths: 1540,
    earningsGrowth3yBps: 1180,
    categoryEarningsGrowth3yBps: 940,
  },
  bondMetrics: null,
  quarterlyReturns: [],
  syncStatus: "ready",
  syncError: null,
  fetchedAt: "2026-12-20T10:30:00.000Z",
  updatedAt: "2026-12-20T10:30:00.000Z",
};

const EQUITY_RESPONSE: GetMarketFundSheetResponseDto = {
  exists: true,
  yahooTicker: "SPY",
  sheet: EQUITY_SHEET,
  monthlyQuotes: [],
  yearRows: [buildSampleYearRow(2026)],
  coverageSummary: {
    monthlyQuotesCount: 24,
    firstYearMonth: "2025-01",
    lastYearMonth: "2026-12",
    yearsCount: 2,
    hasPerformance: true,
    hasRiskStats: true,
    hasEquityMetrics: true,
    hasBondMetrics: false,
  },
  linkedEntities: {
    vehicles: [],
    analysisInstruments: [],
    watchlistInstruments: [],
  },
};

const BOND_RESPONSE: GetMarketFundSheetResponseDto = {
  ...EQUITY_RESPONSE,
  yahooTicker: "0P0000BONO.F",
  yearRows: [],
  coverageSummary: {
    monthlyQuotesCount: 0,
    firstYearMonth: null,
    lastYearMonth: null,
    yearsCount: 0,
    hasPerformance: false,
    hasRiskStats: false,
    hasEquityMetrics: false,
    hasBondMetrics: true,
  },
  sheet: {
    ...EQUITY_SHEET,
    yahooTicker: "0P0000BONO.F",
    shortName: "Vanguard Euro Government Bond Index",
    currency: "EUR",
    morningstarOverallRating: null,
    morningstarReturnRating: null,
    morningstarRiskRating: null,
    trailingReturns: null,
    performanceOverview: null,
    riskStats: [],
    equityMetrics: null,
    bondMetrics: {
      ratings: {
        aaaBps: 4500,
        aaBps: 2500,
        aBps: 2000,
        bbbBps: 1000,
        bbBps: null,
        bBps: null,
        belowBBps: null,
        usGovernmentBps: null,
        otherBps: null,
      },
      effectiveDurationHundredths: 725,
      effectiveMaturityHundredths: 890,
      creditQuality: "AA-",
    },
  },
};

const PARTIAL_UCITS_RESPONSE: GetMarketFundSheetResponseDto = {
  ...BOND_RESPONSE,
  yahooTicker: "0P0001UCITS.F",
  sheet: {
    ...BOND_RESPONSE.sheet!,
    yahooTicker: "0P0001UCITS.F",
    shortName: "Fondo UCITS Parcial",
    assetManager: null,
    category: null,
    terBps: null,
    categoryTerBps: null,
    aumMillions: null,
    dividendYieldBps: null,
    annualHoldingsTurnoverBps: null,
    managerName: null,
    description: null,
    fiftyTwoWeekLowText: null,
    fiftyTwoWeekHighText: null,
    fiftyDayAvgText: null,
    twoHundredDayAvgText: null,
    bondMetrics: null,
  },
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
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

describe("MarketFundSheetView", () => {
  it("muestra estado vacío sin ticker con CTA para añadir ticker Yahoo", () => {
    const onEditTicker = vi.fn();
    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker={null}
        scope="vehicle"
        targetId={TARGET_ID}
        onEditTicker={onEditTicker}
      />,
    );

    expect(
      screen.getByText(/Sin ticker de Yahoo Finance vinculado/i),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Añadir ticker Yahoo/i }),
    );
    expect(onEditTicker).toHaveBeenCalledTimes(1);
  });

  it("muestra skeletons durante la carga y error de API con botón Reintentar", async () => {
    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>(async () => {
      callCount += 1;
      if (callCount === 1) {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Error temporal al leer la ficha local.",
          },
          500,
        );
      }
      return createJsonResponse(EQUITY_RESPONSE);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );

    expect(
      screen.getByRole("status", { name: /Cargando ficha de mercado/i }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText("Error temporal al leer la ficha local."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();
  });

  it("muestra estado sin sincronizar (exists=false) y dispara sincronización con CTA", async () => {
    let synced = false;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/yahoo/fund-sheet/sync")) {
        synced = true;
        const syncResponse: SyncMarketFundSheetResponseDto = {
          reusedCache: false,
          warnings: [],
          sheet: EQUITY_SHEET,
          monthlyQuotesCount: 24,
          propagated: {
            xrayTargetsUpdated: 0,
            dividendTargetsUpdated: 0,
            analysisInstrumentsUpdated: 0,
            watchlistInstrumentsUpdated: 0,
          },
        };
        return createJsonResponse(syncResponse);
      }
      if (!synced) {
        return createJsonResponse({
          ...EQUITY_RESPONSE,
          exists: false,
          sheet: null,
          yearRows: [],
        });
      }
      return createJsonResponse(EQUITY_RESPONSE);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );

    expect(
      await screen.findByText(/Todavía no hay ficha de mercado sincronizada/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Sincronizar desde Yahoo Finance/i }),
    );

    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();
  });

  it("renderiza ficha RV completa con aviso no-EUR, Morningstar, rango 52s, riesgo 3A/5A, matriz solo lectura y descripción colapsable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => createJsonResponse(EQUITY_RESPONSE)),
    );

    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );

    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Divisa no EUR/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Valoración Morningstar: 5 de 5 estrellas/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/conserva tus datos manuales y CSV/i),
    ).toBeInTheDocument();
    expect(screen.getByText("0,09%")).toBeInTheDocument();
    expect(screen.getByText(/Rango 52 semanas/i)).toBeInTheDocument();
    expect(screen.getByText("23,40x")).toBeInTheDocument();

    // Selector de periodo de riesgo 3A -> 5A (verifica Sharpe negativo en 5A)
    fireEvent.click(screen.getByRole("button", { name: "5A" }));
    expect(screen.getByText("-0,35")).toBeInTheDocument();

    // Descripción colapsable
    const toggleBtn = screen.getByRole("button", {
      name: /Ver descripción completa/i,
    });
    fireEvent.click(toggleBtn);
    expect(
      screen.getByRole("button", { name: /Ocultar descripción/i }),
    ).toBeInTheDocument();

    // Matriz mensual en modo solo lectura (sin botón de editar año)
    expect(
      screen.queryByRole("button", { name: /Editar mensuales de/i }),
    ).not.toBeInTheDocument();
  });

  it("renderiza ficha de Renta Fija con calidad crediticia AAA-BBB omitiendo bloque RV y soporta UCITS parciales", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => createJsonResponse(BOND_RESPONSE)),
    );

    const { unmount } = renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="0P0000BONO.F"
        scope="watchlist"
        targetId={TARGET_ID}
      />,
    );

    expect(
      await screen.findByText("Vanguard Euro Government Bond Index"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Calidad crediticia/i)).toBeInTheDocument();
    expect(screen.getByText("AAA")).toBeInTheDocument();
    expect(screen.getByText("45,00%")).toBeInTheDocument();
    expect(
      screen.queryByText(/Valoración y múltiplos de renta variable/i),
    ).not.toBeInTheDocument();

    unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        createJsonResponse(PARTIAL_UCITS_RESPONSE),
      ),
    );

    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="0P0001UCITS.F"
        scope="analysis"
        targetId={TARGET_ID}
      />,
    );

    expect(await screen.findByText("Fondo UCITS Parcial")).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Calidad crediticia/i),
    ).not.toBeInTheDocument();
  });

  it("preserva datos previos si falla el refresco y respeta hiddenBlocks", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        if (String(input).includes("/yahoo/fund-sheet/sync")) {
          return createJsonResponse(
            {
              code: "EXTERNAL_MARKET_DATA_ERROR",
              message: "Yahoo Finance no respondió a tiempo.",
            },
            502,
          );
        }
        return createJsonResponse(EQUITY_RESPONSE);
      }),
    );

    renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="watchlist"
        targetId={TARGET_ID}
        hiddenBlocks={{ monthlyHistory: true }}
      />,
    );

    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Matriz mensual por año/i),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Actualizar desde Yahoo Finance/i }),
    );

    await waitFor(() =>
      expect(
        screen.getByText("Yahoo Finance no respondió a tiempo."),
      ).toBeInTheDocument(),
    );
    // Los datos previos siguen visibles
    expect(screen.getByText("SPDR S&P 500 ETF Trust")).toBeInTheDocument();
    expect(screen.getByText("23,40x")).toBeInTheDocument();
  });
});
