import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchYahooSymbolsResponseDto } from "@/shared/contracts/market-data.contract";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderWithQueryClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_SEARCH_RESPONSE: SearchYahooSymbolsResponseDto = {
  query: "IE00BK5BQT80",
  currencyEnriched: true,
  candidates: [
    {
      symbol: "VWCE.DE",
      name: "Vanguard FTSE All-World UCITS ETF",
      exchange: "GER",
      exchangeDisplay: "XETRA (.DE)",
      quoteType: "ETF",
      currency: "EUR",
      isEur: true,
      isEuropeanExchange: true,
    },
    {
      symbol: "VWRA.L",
      name: "Vanguard FTSE All-World UCITS ETF",
      exchange: "LSE",
      exchangeDisplay: "London Stock Exchange (.L)",
      quoteType: "ETF",
      currency: "USD",
      isEur: false,
      isEuropeanExchange: true,
    },
  ],
};

describe("YahooTickerSearchPopover", () => {
  it("pre-rellena con ISIN prioritario sobre Nombre y no consulta hasta pulsar Buscar", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <YahooTickerSearchPopover
        isin="IE00BK5BQT80"
        name="Vanguard FTSE All-World UCITS ETF"
        onSelectTicker={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Buscar en Yahoo" }));

    const searchInput = screen.getByLabelText("Buscar ticker en Yahoo Finance");
    expect(searchInput).toHaveValue("IE00BK5BQT80");
    expect(
      screen.getByText("Priorizando cotizaciones en EUR y bolsas europeas"),
    ).toBeInTheDocument();

    await user.type(searchInput, "X");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("usa el Nombre si no hay ISIN y valida con Zod antes de consultar", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <YahooTickerSearchPopover
        isin=""
        name="Vanguard Global Stock"
        onSelectTicker={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Buscar en Yahoo" }));
    const searchInput = screen.getByLabelText("Buscar ticker en Yahoo Finance");
    expect(searchInput).toHaveValue("Vanguard Global Stock");

    await user.clear(searchInput);
    await user.type(searchInput, "a");
    await user.click(screen.getByRole("button", { name: "Buscar" }));

    expect(
      await screen.findByText("Introduce al menos 2 caracteres para buscar"),
    ).toBeInTheDocument();
    expect(searchInput).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("muestra candidatos con badges EUR/USD y selecciona en 1 clic cerrando el panel", async () => {
    const user = userEvent.setup();
    const onSelectTicker = vi.fn<(symbol: string) => void>();
    const onParentSubmit = vi.fn();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createJsonResponse(SAMPLE_SEARCH_RESPONSE));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onParentSubmit();
        }}
      >
        <YahooTickerSearchPopover
          isin="IE00BK5BQT80"
          name="Vanguard FTSE All-World"
          onSelectTicker={onSelectTicker}
        />
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Buscar en Yahoo" }));
    const searchInput = screen.getByLabelText("Buscar ticker en Yahoo Finance");
    await user.type(searchInput, "{Enter}");

    expect(onParentSubmit).not.toHaveBeenCalled();
    expect(await screen.findByText("VWCE.DE")).toBeInTheDocument();
    expect(screen.getByText("VWRA.L")).toBeInTheDocument();
    expect(screen.getByText("EUR")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();

    const useButtons = screen.getAllByRole("button", { name: "Usar" });
    expect(useButtons).toHaveLength(2);
    await user.click(useButtons[0]!);

    expect(onSelectTicker).toHaveBeenCalledWith("VWCE.DE");
    await waitFor(() => {
      expect(
        screen.queryByLabelText("Buscar ticker en Yahoo Finance"),
      ).not.toBeInTheDocument();
    });
  });

  it("muestra estado vacío cuando Yahoo no devuelve candidatos y aviso si currencyEnriched es false", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          query: "ZZZNOEXISTE",
          currencyEnriched: true,
          candidates: [],
        }),
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          query: "VWCE",
          currencyEnriched: false,
          candidates: [
            {
              symbol: "VWCE.DE",
              name: "Vanguard FTSE All-World",
              exchange: "GER",
              exchangeDisplay: "XETRA",
              quoteType: "ETF",
              currency: null,
              isEur: false,
              isEuropeanExchange: true,
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <YahooTickerSearchPopover
        isin="ZZZNOEXISTE"
        name=""
        onSelectTicker={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Buscar en Yahoo" }));
    await user.click(screen.getByRole("button", { name: "Buscar" }));

    expect(
      await screen.findByText(/No se encontraron símbolos en Yahoo Finance/i),
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Buscar ticker en Yahoo Finance");
    await user.clear(searchInput);
    await user.type(searchInput, "VWCE");
    await user.click(screen.getByRole("button", { name: "Buscar" }));

    expect(await screen.findByText("VWCE.DE")).toBeInTheDocument();
    expect(
      screen.getByText(/Divisa no verificada temporalmente/i),
    ).toBeInTheDocument();
  });

  it("muestra error de API y permite reintentar", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse(
          {
            code: "MARKET_DATA_RATE_LIMITED",
            message: "Yahoo Finance ha limitado temporalmente las consultas.",
          },
          429,
        ),
      )
      .mockResolvedValueOnce(createJsonResponse(SAMPLE_SEARCH_RESPONSE));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <YahooTickerSearchPopover
        isin="IE00BK5BQT80"
        name=""
        onSelectTicker={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Buscar en Yahoo" }));
    await user.click(screen.getByRole("button", { name: "Buscar" }));

    expect(
      await screen.findByText(
        "Yahoo Finance ha limitado temporalmente las consultas.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("VWCE.DE")).toBeInTheDocument();
  });
});
