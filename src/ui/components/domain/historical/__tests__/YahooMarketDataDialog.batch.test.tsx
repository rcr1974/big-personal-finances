import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ApplyYahooMonthlyBatchResponseDto,
  type PreviewYahooMonthlyBatchResponseDto,
} from "@/shared/contracts/market-data.contract";
import {
  YahooMarketDataDialog,
  type YahooMarketDataDialogProps,
} from "@/ui/components/domain/historical/YahooMarketDataDialog";
import {
  ANALYSIS_VWCE_ID,
  ANALYSIS_SP500_ID,
  WATCHLIST_FUND_ID,
  WATCHLIST_BROKEN_ID,
  ANALYSIS_INSTRUMENTS,
  WATCHLIST_INSTRUMENTS,
  createJsonResponse,
} from "./fixtures/yahoo-dialog.fixtures";
import userEvent from "@testing-library/user-event";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderDialog(props: Partial<YahooMarketDataDialogProps> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <YahooMarketDataDialog
          open={true}
          onOpenChange={vi.fn()}
          defaultScope="analysis"
          defaultInstrumentId={ANALYSIS_VWCE_ID}
          {...props}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("YahooMarketDataDialog (pestaña Lote mensual y resize)", () => {
  it("en pestaña Actualización mensual (lote) permite editar ticker inline, avisa divisa USD, aísla errores e integra Análisis + Watchlist", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onImported = vi.fn();

    const batchPreview: PreviewYahooMonthlyBatchResponseDto = {
      yearMonth: "2026-11",
      isPartialPeriod: false,
      nonEurCount: 1,
      newCount: 2,
      conflictCount: 0,
      errorCount: 1,
      rows: [
        {
          scope: "analysis",
          instrumentId: ANALYSIS_VWCE_ID,
          instrumentName: "Vanguard FTSE All-World UCITS ETF",
          instrumentIsin: "IE00BK5BQT80",
          yahooTicker: "VWCE.DE",
          tickerChanged: false,
          yearMonth: "2026-11",
          lastTradingDate: "2026-11-30",
          closePrice: "138.450",
          returnBps: 218,
          currency: "EUR",
          isNonEurCurrency: false,
          isPartialPeriod: false,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: true,
          selectable: true,
          errorMessage: null,
        },
        {
          scope: "analysis",
          instrumentId: ANALYSIS_SP500_ID,
          instrumentName: "S&P 500 Index",
          instrumentIsin: "SPX",
          yahooTicker: "^GSPC",
          tickerChanged: false,
          yearMonth: "2026-11",
          lastTradingDate: "2026-11-30",
          closePrice: "6010.50",
          returnBps: 195,
          currency: "USD",
          isNonEurCurrency: true,
          isPartialPeriod: false,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: false,
          selectable: true,
          errorMessage: null,
        },
        {
          scope: "watchlist",
          instrumentId: WATCHLIST_FUND_ID,
          instrumentName: "Vanguard Global Stock Index EUR",
          instrumentIsin: "IE00B03HD191",
          yahooTicker: "0P00000RQC.F",
          tickerChanged: true,
          yearMonth: "2026-11",
          lastTradingDate: "2026-11-30",
          closePrice: "48.912",
          returnBps: 231,
          currency: "EUR",
          isNonEurCurrency: false,
          isPartialPeriod: false,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: true,
          selectable: true,
          errorMessage: null,
        },
        {
          scope: "watchlist",
          instrumentId: WATCHLIST_BROKEN_ID,
          instrumentName: "Fondo Ticker Inexistente",
          instrumentIsin: "IE0000000009",
          yahooTicker: "BROKEN.XX",
          tickerChanged: false,
          yearMonth: "2026-11",
          lastTradingDate: null,
          closePrice: null,
          returnBps: null,
          currency: null,
          isNonEurCurrency: false,
          isPartialPeriod: false,
          status: "error",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: false,
          selectable: false,
          errorMessage:
            "No se ha encontrado el ticker indicado en Yahoo Finance.",
        },
      ],
    };

    const batchApply: ApplyYahooMonthlyBatchResponseDto = {
      yearMonth: "2026-11",
      analysisImportedCount: 1,
      watchlistImportedCount: 1,
      overwrittenCount: 0,
      tickersSavedCount: 1,
    };

    let previewCalls = 0;
    let applyBody: unknown = null;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === "/api/instruments") {
          return createJsonResponse({ instruments: ANALYSIS_INSTRUMENTS });
        }
        if (url.pathname === "/api/watchlist") {
          return createJsonResponse({ instruments: WATCHLIST_INSTRUMENTS });
        }
        if (url.pathname === "/api/market-data/yahoo/monthly-batch/preview") {
          previewCalls += 1;
          return createJsonResponse(batchPreview);
        }
        if (url.pathname === "/api/market-data/yahoo/monthly-batch/apply") {
          applyBody = JSON.parse(String(init?.body ?? "{}"));
          return createJsonResponse(batchApply);
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado" },
          404,
        );
      }),
    );

    renderDialog({
      defaultTab: "monthly_batch",
      onOpenChange,
      onImported,
    });

    // Inicialmente 3 instrumentos tienen ticker (VWCE.DE, ^GSPC, BROKEN.XX) y 1 está "Sin ticker"
    expect(
      await screen.findByRole("button", {
        name: /Consultar mes \(3 con ticker\)/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sin ticker")).toBeInTheDocument();

    // Validación inline de ticker inválido en lote (no llama a API y marca aria-invalid)
    const watchlistTickerInput = screen.getByLabelText(
      /Ticker Yahoo de Vanguard Global Stock Index EUR/i,
    );
    await user.type(watchlistTickerInput, "bad/ticker");
    await user.click(
      screen.getByRole("button", { name: /Consultar mes \(4 con ticker\)/i }),
    );
    expect(
      await screen.findByText(/Revisa el formato de los tickers marcados/i),
    ).toBeInTheDocument();
    expect(watchlistTickerInput).toHaveAttribute("aria-invalid", "true");
    expect(previewCalls).toBe(0);

    // Corregir ticker inline y consultar los 4
    await user.clear(watchlistTickerInput);
    await user.type(watchlistTickerInput, "0p00000rqc.f");

    expect(
      screen.getByRole("button", { name: /Consultar mes \(4 con ticker\)/i }),
    ).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: /Consultar mes \(4 con ticker\)/i }),
    );

    // Banner amarillo por USD, fila con error aislada (Ticker no encontrado + checkbox deshabilitado)
    expect(
      await screen.findByText(/devuelve cotización en divisa distinta de EUR/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Divisa USD")).toBeInTheDocument();
    expect(screen.getByText("Ticker no encontrado")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Seleccionar Fondo Ticker Inexistente"),
    ).toBeDisabled();

    // El aviso no-EUR reacciona al filtro de ámbito (Watchlist solo tiene EUR/error -> se oculta)
    await user.click(screen.getByRole("button", { name: /^Watchlist \(2\)$/i }));
    expect(
      screen.queryByText(/devuelve cotización en divisa distinta de EUR/i),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Todos \(4\)$/i }));
    expect(
      screen.getByText(/devuelve cotización en divisa distinta de EUR/i),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/1 en Análisis, 1 en Watchlist/i),
    ).toBeInTheDocument();

    const integrateBtn = screen.getByRole("button", {
      name: "Integrar 2 seleccionados",
    });
    expect(integrateBtn).toBeEnabled();
    await user.click(integrateBtn);

    await waitFor(() => {
      expect(onImported).toHaveBeenCalledTimes(1);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(applyBody).toEqual(
      expect.objectContaining({
        saveYahooTickers: true,
        items: [
          expect.objectContaining({
            scope: "analysis",
            instrumentId: ANALYSIS_VWCE_ID,
            yahooTicker: "VWCE.DE",
            closePrice: "138.450",
            returnBps: 218,
          }),
          expect.objectContaining({
            scope: "watchlist",
            instrumentId: WATCHLIST_FUND_ID,
            yahooTicker: "0P00000RQC.F",
            closePrice: "48.912",
            returnBps: 231,
          }),
        ],
      }),
    );
  });

  it("usa cabeceras sticky opacas sin transparencia y permite redimensionar el modal arrastrando bordes/esquinas", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === "/api/instruments") {
          return createJsonResponse({ instruments: ANALYSIS_INSTRUMENTS });
        }
        if (url.pathname === "/api/watchlist") {
          return createJsonResponse({ instruments: WATCHLIST_INSTRUMENTS });
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado" },
          404,
        );
      }),
    );

    renderDialog({ defaultTab: "monthly_batch" });

    const table = await screen.findByRole("table", {
      name: /Vista previa de actualización mensual en lote/i,
    });
    const thead = table.querySelector("thead");
    expect(thead).not.toBeNull();
    expect(thead?.className).toContain("bg-surface-subtle");
    expect(thead?.className).not.toContain("bg-surface-subtle/40");
    expect(table.parentElement?.className).toContain("overflow-auto");

    const dialog = screen.getByRole("dialog");
    expect(dialog.style.width).toBe("");
    expect(dialog.style.height).toBe("");

    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 50,
      top: 50,
      left: 100,
      right: 996,
      bottom: 650,
      width: 896,
      height: 600,
      toJSON: () => ({}),
    });

    const seHandle = screen.getByLabelText(
      /Redimensionar ventana desde esquina inferior derecha/i,
    );
    fireEvent(
      seHandle,
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 996,
        clientY: 650,
      }),
    );
    fireEvent(
      window,
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 1036,
        clientY: 680,
      }),
    );
    fireEvent(window, new MouseEvent("pointerup", { bubbles: true }));

    expect(dialog.style.width).toBe("976px");
    expect(dialog.style.height).toBe("660px");

    // Doble clic en el tirador restaura el tamaño por defecto
    fireEvent.doubleClick(seHandle);
    expect(dialog.style.width).toBe("");
    expect(dialog.style.height).toBe("");
  });
});
