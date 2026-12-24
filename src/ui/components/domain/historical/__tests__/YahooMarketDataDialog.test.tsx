import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";
import type {
  ApplyYahooMonthlyBatchResponseDto,
  ApplyYahooRangeResponseDto,
  PreviewYahooMonthlyBatchResponseDto,
  PreviewYahooRangeResponseDto,
} from "@/shared/contracts/market-data.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import {
  YahooMarketDataDialog,
  type YahooMarketDataDialogProps,
} from "@/ui/components/domain/historical/YahooMarketDataDialog";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ANALYSIS_VWCE_ID = "11111111-1111-4111-8111-111111111111";
const ANALYSIS_SP500_ID = "22222222-2222-4222-8222-222222222222";
const WATCHLIST_FUND_ID = "33333333-3333-4333-8333-333333333333";
const WATCHLIST_BROKEN_ID = "44444444-4444-4444-8444-444444444444";

const ANALYSIS_INSTRUMENTS: AnalysisInstrumentDto[] = [
  {
    id: ANALYSIS_VWCE_ID,
    name: "Vanguard FTSE All-World UCITS ETF",
    isinOrTicker: "IE00BK5BQT80",
    yahooTicker: "VWCE.DE",
    type: "etf",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 2,
    monthlyRecordsCount: 1,
    firstYear: 2024,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: ANALYSIS_SP500_ID,
    name: "S&P 500 Index",
    isinOrTicker: "SPX",
    yahooTicker: "^GSPC",
    type: "index",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 0,
    monthlyRecordsCount: 0,
    firstYear: null,
    lastYear: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const WATCHLIST_INSTRUMENTS: WatchlistInstrumentDto[] = [
  {
    id: WATCHLIST_FUND_ID,
    name: "Vanguard Global Stock Index EUR",
    isin: "IE00B03HD191",
    ticker: "VGSI",
    yahooTicker: null,
    morningstarId: null,
    type: "fund",
    assetManager: "Vanguard",
    terBps: 18,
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
  },
  {
    id: WATCHLIST_BROKEN_ID,
    name: "Fondo Ticker Inexistente",
    isin: "IE0000000009",
    ticker: null,
    yahooTicker: "BROKEN.XX",
    morningstarId: null,
    type: "etf",
    assetManager: null,
    terBps: null,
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
  },
];

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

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

describe("YahooMarketDataDialog", () => {
  it("valida ticker/rango con Zod, previsualiza histórico mensual con conflictos y aplica solo las filas seleccionadas", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onImported = vi.fn();

    const rangePreview: PreviewYahooRangeResponseDto = {
      scope: "analysis",
      instrumentId: ANALYSIS_VWCE_ID,
      instrumentName: "Vanguard FTSE All-World UCITS ETF",
      granularity: "monthly",
      meta: {
        symbol: "VWCE.DE",
        shortName: "Vanguard FTSE All-World UCITS ETF",
        exchangeName: "XETRA",
        currency: "EUR",
        isNonEurCurrency: false,
      },
      warnings: [
        "Se han detectado 1 mes con datos ya guardados. Marca solo las filas que quieras sobrescribir.",
      ],
      totalCount: 3,
      newCount: 2,
      conflictCount: 1,
      partialCount: 1,
      rows: [
        {
          period: "2026-01",
          lastTradingDate: "2026-01-23",
          closePrice: "136.420",
          returnBps: 185,
          isPartialPeriod: true,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: true,
          selectable: true,
          message: null,
        },
        {
          period: "2025-12",
          lastTradingDate: "2025-12-30",
          closePrice: "133.940",
          returnBps: 214,
          isPartialPeriod: false,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: true,
          selectable: true,
          message: null,
        },
        {
          period: "2025-11",
          lastTradingDate: "2025-11-28",
          closePrice: "131.134",
          returnBps: 310,
          isPartialPeriod: false,
          status: "conflict",
          hasConflict: true,
          existingClosePrice: "131.000",
          existingReturnBps: 308,
          existingSource: "manual",
          defaultSelected: false,
          selectable: true,
          message: null,
        },
      ],
    };

    const rangeApply: ApplyYahooRangeResponseDto = {
      scope: "analysis",
      instrumentId: ANALYSIS_VWCE_ID,
      granularity: "monthly",
      importedCount: 3,
      overwrittenCount: 1,
      tickerSaved: true,
    };

    const capturedPayloads: Array<{ url: string; body: unknown }> = [];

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
        if (url.pathname === "/api/market-data/yahoo/range/preview") {
          capturedPayloads.push({
            url: url.pathname,
            body: JSON.parse(String(init?.body ?? "{}")),
          });
          return createJsonResponse(rangePreview);
        }
        if (url.pathname === "/api/market-data/yahoo/range/apply") {
          capturedPayloads.push({
            url: url.pathname,
            body: JSON.parse(String(init?.body ?? "{}")),
          });
          return createJsonResponse(rangeApply);
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado" },
          404,
        );
      }),
    );

    renderDialog({ onOpenChange, onImported });

    const tickerInput = await screen.findByLabelText(/Ticker Yahoo Finance/i);
    await waitFor(() => {
      expect(tickerInput).toHaveValue("VWCE.DE");
    });

    // 1. Validación Zod cliente: ticker malicioso rechazado sin llamar a preview
    await user.clear(tickerInput);
    await user.type(tickerInput, "https://evil/path");
    await user.click(screen.getByRole("button", { name: /Consultar Yahoo/i }));
    expect(
      await screen.findByText(/Formato de ticker Yahoo no válido/i),
    ).toBeInTheDocument();
    expect(tickerInput).toHaveAttribute("aria-invalid", "true");
    expect(capturedPayloads).toHaveLength(0);

    // 2. Corregir ticker y rango válido -> Consultar Yahoo
    await user.clear(tickerInput);
    await user.type(tickerInput, "VWCE.DE");

    const fromInput = screen.getByLabelText(/^Desde$/i);
    const toInput = screen.getByLabelText(/^Hasta$/i);
    await user.clear(fromInput);
    await user.type(fromInput, "2025-11");
    await user.clear(toInput);
    await user.type(toInput, "2026-01");

    await user.click(screen.getByRole("button", { name: /Consultar Yahoo/i }));

    // 3. Verificar metadatos, alerta, contadores y tabla con Dato actual en BD
    expect(await screen.findByText(/Divisa:\s*EUR/i)).toBeInTheDocument();
    expect(screen.getByText(/2 nuevos/i)).toBeInTheDocument();
    expect(screen.getByText(/1 conflicto/i)).toBeInTheDocument();
    expect(screen.getByText(/1 mes en curso/i)).toBeInTheDocument();

    const table = screen.getByRole("table", {
      name: /Vista previa histórica de Yahoo Finance/i,
    });
    expect(within(table).getByText("Enero 2026")).toBeInTheDocument();
    expect(within(table).getByText("23 ene 2026")).toBeInTheDocument();
    expect(within(table).getByText("136,420")).toBeInTheDocument();
    expect(within(table).getByText("+1,85%")).toBeInTheDocument();
    expect(within(table).getByText("+3,08% · Manual")).toBeInTheDocument();
    expect(within(table).getByText("Conflicto")).toBeInTheDocument();

    // Por defecto solo los 2 nuevos están marcados
    expect(
      screen.getByRole("button", { name: "Integrar 2 registros" }),
    ).toBeEnabled();

    // 4. Probar acciones rápidas Desmarcar -> Marcar todos -> Solo nuevos
    await user.click(screen.getByRole("button", { name: "Desmarcar" }));
    expect(
      screen.getByRole("button", { name: "Integrar 0 registros" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Marcar todos" }));
    expect(within(table).getByText("Sobrescribirá")).toBeInTheDocument();
    expect(
      screen.getByText(/1 registro existente será sobrescrito/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Integrar 3 registros" }),
    ).toBeEnabled();

    // 4b. Editar el ticker tras previsualizar invalida la vista previa y bloquea Integrar hasta re-consultar
    await user.clear(tickerInput);
    await user.type(tickerInput, "IWDA.AS");
    expect(
      screen.queryByRole("table", {
        name: /Vista previa histórica de Yahoo Finance/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Integrar 0 registros" }),
    ).toBeDisabled();

    // Restaurar VWCE.DE, re-consultar, marcar todos + activar Reemplazar serie completa
    await user.clear(tickerInput);
    await user.type(tickerInput, "VWCE.DE");
    await user.click(screen.getByRole("button", { name: /Consultar Yahoo/i }));
    await screen.findByRole("table", {
      name: /Vista previa histórica de Yahoo Finance/i,
    });
    await user.click(screen.getByRole("button", { name: "Marcar todos" }));
    await user.click(screen.getByLabelText(/Reemplazar serie completa/i));

    // 5. Confirmar integración
    await user.click(
      screen.getByRole("button", { name: "Integrar 3 registros" }),
    );

    await waitFor(() => {
      expect(onImported).toHaveBeenCalledTimes(1);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);

    const applyCall = capturedPayloads.find(
      (call) => call.url === "/api/market-data/yahoo/range/apply",
    );
    expect(applyCall?.body).toEqual({
      scope: "analysis",
      instrumentId: ANALYSIS_VWCE_ID,
      yahooTicker: "VWCE.DE",
      saveYahooTicker: true,
      granularity: "monthly",
      replaceAll: true,
      entries: [
        { yearMonth: "2026-01", closePrice: "136.420", returnBps: 185 },
        { yearMonth: "2025-12", closePrice: "133.940", returnBps: 214 },
        { yearMonth: "2025-11", closePrice: "131.134", returnBps: 310 },
      ],
    });
  });

  it("muestra alerta amarilla no bloqueante para divisa ≠ EUR y error de API con botón Reintentar", async () => {
    const user = userEvent.setup();
    let failFirst = true;

    const usdPreview: PreviewYahooRangeResponseDto = {
      scope: "analysis",
      instrumentId: ANALYSIS_SP500_ID,
      instrumentName: "S&P 500 Index",
      granularity: "annual",
      meta: {
        symbol: "^GSPC",
        shortName: "S&P 500",
        exchangeName: "SNP",
        currency: "USD",
        isNonEurCurrency: true,
      },
      warnings: [
        "Yahoo Finance devuelve precios en USD (no EUR). Cierre trabaja en EUR y no convierte divisas automáticamente.",
      ],
      totalCount: 1,
      newCount: 1,
      conflictCount: 0,
      partialCount: 0,
      rows: [
        {
          period: "2025",
          lastTradingDate: "2025-12-31",
          closePrice: "5900.12",
          returnBps: 1840,
          isPartialPeriod: false,
          status: "new",
          hasConflict: false,
          existingClosePrice: null,
          existingReturnBps: null,
          existingSource: null,
          defaultSelected: false,
          selectable: true,
          message: null,
        },
      ],
    };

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
        if (url.pathname === "/api/market-data/yahoo/range/preview") {
          if (failFirst) {
            failFirst = false;
            return createJsonResponse(
              {
                code: "MARKET_DATA_TIMEOUT",
                message: "Yahoo Finance no respondió a tiempo.",
              },
              504,
            );
          }
          return createJsonResponse(usdPreview);
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado" },
          404,
        );
      }),
    );

    renderDialog({ defaultInstrumentId: ANALYSIS_SP500_ID });

    const tickerInput = await screen.findByLabelText(/Ticker Yahoo Finance/i);
    await waitFor(() => {
      expect(tickerInput).toHaveValue("^GSPC");
    });

    await user.click(screen.getByRole("button", { name: "Anual" }));
    await user.click(screen.getByRole("button", { name: /Consultar Yahoo/i }));

    expect(
      await screen.findByText("Yahoo Finance no respondió a tiempo."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText(/Divisa:\s*USD/i)).toBeInTheDocument();
    expect(
      screen.getByText(/no convierte divisas automáticamente/i),
    ).toBeInTheDocument();
  });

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
