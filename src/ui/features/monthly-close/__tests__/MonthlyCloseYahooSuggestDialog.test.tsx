import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SuggestMonthlyCloseValuationsResponseDto } from "@/shared/contracts/monthly-close.contract";
import { MonthlyCloseYahooSuggestDialog } from "@/ui/features/monthly-close/yahoo-suggest/MonthlyCloseYahooSuggestDialog";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VWCE_ID = "11111111-1111-4111-8111-111111111111";
const IWDA_ID = "22222222-2222-4222-8222-222222222222";
const AAPL_ID = "33333333-3333-4333-8333-333333333333";
const FIDELITY_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_RESPONSE: SuggestMonthlyCloseValuationsResponseDto = {
  yearMonth: "2026-11",
  isPartialMonth: false,
  priceMode: "raw",
  eligibleCount: 2,
  excludedCount: 2,
  suggestions: [
    {
      vehicleId: VWCE_ID,
      vehicleName: "Vanguard FTSE All-World UCITS ETF",
      institution: "MyInvestor",
      yahooTicker: "VWCE.DE",
      currency: "EUR",
      lastTradingDate: "2026-11-30",
      infoUnits: "45.2000",
      closePrice: "136.42",
      suggestedUnitPriceCents: 13642,
      suggestedTotalValueCents: 616618,
      previousValueCents: 598000,
      deltaVsPreviousBps: 311,
    },
    {
      vehicleId: IWDA_ID,
      vehicleName: "iShares Core MSCI World UCITS ETF",
      institution: "MyInvestor",
      yahooTicker: "IWDA.AS",
      currency: "EUR",
      lastTradingDate: "2026-11-30",
      infoUnits: "210.0000",
      closePrice: "98.65",
      suggestedUnitPriceCents: 9865,
      suggestedTotalValueCents: 2071650,
      previousValueCents: 2012000,
      deltaVsPreviousBps: 296,
    },
  ],
  excluded: [
    {
      vehicleId: AAPL_ID,
      vehicleName: "Apple Inc.",
      institution: "IBKR",
      yahooTicker: "AAPL",
      currency: "USD",
      reason: "non_eur_currency",
      message: "Excluido: cotiza en USD",
    },
    {
      vehicleId: FIDELITY_ID,
      vehicleName: "Fidelity MSCI World Index Fund",
      institution: "MyInvestor",
      yahooTicker: null,
      currency: null,
      reason: "missing_info_units",
      message: "Sin participaciones registradas",
    },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("MonthlyCloseYahooSuggestDialog", () => {
  it("muestra elegibles en EUR preseleccionados, excluidos con motivo y aplica únicamente los marcados al borrador", async () => {
    const user = userEvent.setup();
    const onApplySuggestions = vi.fn();
    const deferred: { resolve?: (res: Response) => void } = {};
    const pending = new Promise<Response>((resolve) => {
      deferred.resolve = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => pending),
    );

    renderWithQueryClient(
      <MonthlyCloseYahooSuggestDialog
        open={true}
        onOpenChange={vi.fn()}
        yearMonth="2026-11"
        onApplySuggestions={onApplySuggestions}
      />,
    );

    expect(
      screen.getByText("Sugerir valoraciones desde Yahoo"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Noviembre 2026 · Precio de cierre real \(close\) del último día hábil en EUR/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();

    deferred.resolve?.(createJsonResponse(SAMPLE_RESPONSE));

    expect(
      await screen.findByText("Vehículos elegibles en EUR (2)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Vehículos excluidos automáticamente (2)"),
    ).toBeInTheDocument();
    expect(screen.getByText("6.166,18 €")).toBeInTheDocument();
    expect(screen.getByText("+3,11%")).toBeInTheDocument();
    expect(screen.getByText("20.716,50 €")).toBeInTheDocument();
    expect(screen.getByText("Excluido: cotiza en USD")).toBeInTheDocument();
    expect(
      screen.getByText("Sin participaciones registradas"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Ningún valor se guarda en base de datos hasta confirmar el cierre/i,
      ),
    ).toBeInTheDocument();

    // Desmarcar IWDA -> queda solo VWCE
    const iwdaCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar iShares Core MSCI World UCITS ETF/i,
    });
    expect(iwdaCheckbox).toBeChecked();
    await user.click(iwdaCheckbox);

    const applyButton = screen.getByRole("button", {
      name: /Aplicar 1 sugerencia al borrador/i,
    });
    expect(applyButton).toBeEnabled();
    await user.click(applyButton);

    await waitFor(() => {
      expect(onApplySuggestions).toHaveBeenCalledWith([
        SAMPLE_RESPONSE.suggestions[0],
      ]);
    });
  });

  it("muestra error con Reintentar y estado Empty cuando no hay vehículos elegibles en EUR (manteniendo la lista de excluidos)", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => {
        attempt += 1;
        if (attempt === 1) {
          return createJsonResponse(
            {
              code: "MARKET_DATA_TIMEOUT",
              message: "Tiempo de espera agotado consultando Yahoo Finance.",
            },
            504,
          );
        }
        return createJsonResponse({
          yearMonth: "2026-11",
          isPartialMonth: true,
          priceMode: "raw",
          eligibleCount: 0,
          excludedCount: 1,
          suggestions: [],
          excluded: [SAMPLE_RESPONSE.excluded[0]!],
        } satisfies SuggestMonthlyCloseValuationsResponseDto);
      }),
    );

    renderWithQueryClient(
      <MonthlyCloseYahooSuggestDialog
        open={true}
        onOpenChange={vi.fn()}
        yearMonth="2026-11"
        onApplySuggestions={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(
        "Tiempo de espera agotado consultando Yahoo Finance.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText(
        /Ningún vehículo es elegible para sugerencia en EUR/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/mes en curso/i)).toBeInTheDocument();
    expect(screen.getByText("Excluido: cotiza en USD")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Aplicar 0 sugerencias al borrador/i,
      }),
    ).toBeDisabled();
  });
});
