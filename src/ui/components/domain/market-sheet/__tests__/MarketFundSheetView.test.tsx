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
import type { GetMarketFundSheetResponseDto } from "@/shared/contracts/market-fund-sheet.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import {
  buildBondMarketFundSheetResponseFixture,
  buildMarketFundSheetFixture,
  buildMarketFundSheetResponseFixture,
  buildPartialUcitsSheetResponseFixture,
  buildSyncMarketFundSheetResponseFixture,
} from "@/ui/components/domain/market-sheet/__tests__/market-sheet-test.fixtures";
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

const TARGET_ID = "22222222-2222-4222-8222-222222222222";

const EQUITY_SHEET = buildMarketFundSheetFixture({
  yahooTicker: "SPY",
  shortName: "SPDR S&P 500 ETF Trust",
  currency: "USD",
  exchangeName: "NYSE Arca",
  terBps: 9,
  aumCurrency: "USD",
  description:
    "Replica el índice S&P 500 de renta variable estadounidense de gran capitalización con liquidez institucional y costes reducidos. ".repeat(
      4,
    ),
  riskStats: [
    ...buildMarketFundSheetFixture().riskStats,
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
    ...buildMarketFundSheetFixture().equityMetrics!,
    peHundredths: 2340,
  },
});

const EQUITY_RESPONSE: GetMarketFundSheetResponseDto = {
  ...buildMarketFundSheetResponseFixture("SPY"),
  sheet: EQUITY_SHEET,
};

const BOND_RESPONSE = buildBondMarketFundSheetResponseFixture();
const PARTIAL_UCITS_RESPONSE = buildPartialUcitsSheetResponseFixture();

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
  const result = render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
  return {
    ...result,
    rerenderWithClient: (nextUi: ReactNode) =>
      result.rerender(
        <QueryClientProvider client={queryClient}>{nextUi}</QueryClientProvider>,
      ),
  };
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
        return createJsonResponse(
          buildSyncMarketFundSheetResponseFixture("SPY", {
            sheet: EQUITY_SHEET,
          }),
        );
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
    fireEvent.click(
      screen.getByRole("button", { name: /Ver descripción completa/i }),
    );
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
    expect(screen.getByText("SPDR S&P 500 ETF Trust")).toBeInTheDocument();
    expect(screen.getByText("23,40x")).toBeInTheDocument();
  });

  it("permite reintentar y no bloquea el botón si la ficha persistida quedó en syncStatus='syncing' sin petición activa", async () => {
    let recovered = false;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        if (String(input).includes("/yahoo/fund-sheet/sync")) {
          recovered = true;
          return createJsonResponse(
            buildSyncMarketFundSheetResponseFixture("SPY", {
              sheet: EQUITY_SHEET,
            }),
          );
        }
        return createJsonResponse(
          recovered
            ? EQUITY_RESPONSE
            : {
                ...EQUITY_RESPONSE,
                sheet: { ...EQUITY_SHEET, syncStatus: "syncing" },
              },
        );
      }),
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
    expect(
      screen.getByText(/Sincronización interrumpida/i),
    ).toBeInTheDocument();

    const refreshBtn = screen.getByRole("button", {
      name: /Actualizar desde Yahoo Finance/i,
    });
    expect(refreshBtn).not.toBeDisabled();

    fireEvent.click(refreshBtn);

    expect(await screen.findByText("Actualizado")).toBeInTheDocument();
  });

  it("aísla warnings y errores de syncMutation al cambiar de ticker sin desmontar", async () => {
    let syncAttempt = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/yahoo/fund-sheet/sync")) {
          syncAttempt += 1;
          if (syncAttempt === 1) {
            return createJsonResponse(
              buildSyncMarketFundSheetResponseFixture("SPY", {
                sheet: EQUITY_SHEET,
                warnings: ["Aviso exclusivo de SPY"],
              }),
            );
          }
          return createJsonResponse(
            {
              code: "MARKET_DATA_UNAVAILABLE",
              message: "Error exclusivo de SPY",
            },
            502,
          );
        }
        if (url.includes("0P0000BONO.F")) {
          return createJsonResponse(BOND_RESPONSE);
        }
        return createJsonResponse(EQUITY_RESPONSE);
      }),
    );

    const { rerenderWithClient } = renderWithQueryClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );

    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();

    // 1. Warning de SPY no debe sangrar al cambiar a 0P0000BONO.F
    fireEvent.click(
      screen.getByRole("button", { name: /Actualizar desde Yahoo Finance/i }),
    );
    expect(
      await screen.findByText("Aviso exclusivo de SPY"),
    ).toBeInTheDocument();

    rerenderWithClient(
      <MarketFundSheetView
        yahooTicker="0P0000BONO.F"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );
    expect(
      await screen.findByText("Vanguard Euro Government Bond Index"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Aviso exclusivo de SPY"),
    ).not.toBeInTheDocument();

    // 2. Volver a SPY, provocar error de mutación y verificar que tampoco sangra a 0P0000BONO.F
    rerenderWithClient(
      <MarketFundSheetView
        yahooTicker="SPY"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );
    expect(
      await screen.findByText("SPDR S&P 500 ETF Trust"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Actualizar desde Yahoo Finance/i }),
    );
    expect(
      await screen.findByText("Error exclusivo de SPY"),
    ).toBeInTheDocument();

    rerenderWithClient(
      <MarketFundSheetView
        yahooTicker="0P0000BONO.F"
        scope="vehicle"
        targetId={TARGET_ID}
      />,
    );
    expect(
      await screen.findByText("Vanguard Euro Government Bond Index"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Error exclusivo de SPY"),
    ).not.toBeInTheDocument();
  });
});
