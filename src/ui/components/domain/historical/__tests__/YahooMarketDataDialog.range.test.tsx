import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ApplyYahooRangeResponseDto,
  type PreviewYahooRangeResponseDto,
} from "@/shared/contracts/market-data.contract";
import {
  YahooMarketDataDialog,
  type YahooMarketDataDialogProps,
} from "@/ui/components/domain/historical/YahooMarketDataDialog";
import {
  ANALYSIS_VWCE_ID,
  ANALYSIS_SP500_ID,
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

describe("YahooMarketDataDialog (pestaña Rango histórico)", () => {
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
        "Yahoo Finance devuelve precios en USD (no EUR). FinTrack trabaja en EUR y no convierte divisas automáticamente.",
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
});
