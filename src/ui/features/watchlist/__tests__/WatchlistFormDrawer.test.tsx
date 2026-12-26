import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MSCI_ID = "11111111-1111-4111-8111-111111111111";
const SP500_INDEX_ID = "55555555-5555-4555-8555-555555555555";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";
const LINK_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_MSCI: WatchlistInstrumentDto = {
  id: MSCI_ID,
  name: "MSCI World (EUR, Acumulación)",
  isin: null,
  ticker: "NDDUWI",
  yahooTicker: null,
  morningstarId: null,
  type: "index",
  assetManager: null,
  category: null,
  aumMillions: null,
  aumCurrency: null,
  dividendYieldBps: null,
  terBps: null,
  benchmarkInstrumentId: null,
  benchmarkInstrumentName: null,
  benchmarkLabel: null,
  linkedVehicleId: null,
  inPortfolio: false,
  matchedVehicleId: null,
  matchedVehicleName: null,
  benchmarkKey: "msci_world_eur",
  isBenchmark: true,
  description: null,
  notes: null,
  links: [],
  tags: [],
  annualYearsCount: 25,
  monthlyRecordsCount: 0,
  firstYear: 2001,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SAMPLE_SP500_INDEX: WatchlistInstrumentDto = {
  ...SAMPLE_MSCI,
  id: SP500_INDEX_ID,
  name: "S&P 500 Net EUR",
  ticker: "SPX",
  benchmarkKey: null,
  isBenchmark: false,
};

const SAMPLE_FUND: WatchlistInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index Fund",
  isin: "IE00BYX5NX33",
  ticker: "FMWI",
  yahooTicker: null,
  morningstarId: "F00000X06T",
  type: "fund",
  assetManager: "Fidelity International",
  category: null,
  aumMillions: null,
  aumCurrency: null,
  dividendYieldBps: null,
  terBps: 12,
  benchmarkInstrumentId: MSCI_ID,
  benchmarkInstrumentName: SAMPLE_MSCI.name,
  benchmarkLabel: "MSCI World Net EUR",
  linkedVehicleId: VEHICLE_ID,
  inPortfolio: true,
  matchedVehicleId: VEHICLE_ID,
  matchedVehicleName: "Fidelity Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  description: "Fondo indexado de acumulación.",
  notes: "Candidato principal por bajas comisiones.",
  links: [
    {
      id: LINK_ID,
      provider: "morningstar",
      label: "Ficha Morningstar",
      url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
      sortOrder: 0,
    },
  ],
  tags: ["RV Global", "Bajo TER"],
  annualYearsCount: 2,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const VEHICLES_RESPONSE: ListVehiclesResponseDto = {
  vehicles: [
    {
      id: VEHICLE_ID,
      name: "Fidelity Cartera",
      isinOrTicker: "IE00BYX5NX33",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1000000,
      currentValueCents: 1200000,
      startMonth: "2025-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: false,
      archivedAt: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    },
  ],
  totalActiveValueCents: 1200000,
  availableInstitutions: ["MyInvestor"],
};

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("WatchlistFormDrawer", () => {
  it("valida TER, enlaces https:// (rechazando http:// y javascript:), gestiona chips de etiquetas y crea la ficha enriquecida", async () => {
    const user = userEvent.setup({ delay: null });
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <WatchlistFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        benchmarkOptions={[SAMPLE_MSCI, SAMPLE_SP500_INDEX]}
        availableTags={["RV Global", "Value"]}
        onSubmit={onSubmit}
      />,
    );

    // 1. Enviar vacío -> error Zod nombre obligatorio
    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    const nameInput = screen.getByLabelText(/Nombre del instrumento/i);
    expect(
      await screen.findByText("El nombre es obligatorio"),
    ).toBeInTheDocument();
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();

    // 2. Rellenar identificación + TER inválido negativo
    await user.click(nameInput);
    await user.paste("Fundsmith Equity T EUR");

    const assetManagerInput = screen.getByLabelText(/Gestora \/ Emisor/i);
    await user.click(assetManagerInput);
    await user.paste("Fundsmith");

    const isinInput = screen.getByLabelText(/^ISIN$/i);
    await user.click(isinInput);
    await user.paste("lu0690375182");

    const tickerInput = screen.getByLabelText(/^Ticker$/i);
    await user.click(tickerInput);
    await user.paste("fseq");

    const yahooTickerInput = screen.getByLabelText(/Ticker Yahoo Finance/i);
    await user.click(yahooTickerInput);
    await user.paste("0p0000t79m.f");

    const morningstarIdInput = screen.getByLabelText(/ID de Morningstar/i);
    await user.click(morningstarIdInput);
    await user.paste("f00000lk2q");

    const terInput = screen.getByLabelText(/TER anual/i);
    await user.click(terInput);
    await user.paste("-0,50");

    const categoryInput = screen.getByLabelText(/^Categoría$/i);
    await user.click(categoryInput);
    await user.paste("RV Global Cap. Grande Blend");

    const aumInput = screen.getByLabelText(/Patrimonio \(AUM\)/i);
    await user.click(aumInput);
    await user.paste("-100");

    const aumCurrencyInput = screen.getByLabelText(/Divisa AUM/i);
    await user.click(aumCurrencyInput);
    await user.paste("eur");

    const dividendYieldInput = screen.getByLabelText(
      /Rentabilidad por dividendo/i,
    );
    await user.click(dividendYieldInput);
    await user.paste("-2,5");

    // 3. Añadir etiquetas (con deduplicación case-insensitive)
    const tagInput = screen.getByLabelText(/Añadir etiqueta/i);
    await user.click(tagInput);
    await user.paste("Quality");
    await user.click(screen.getByRole("button", { name: /^Añadir$/i }));
    await user.click(tagInput);
    await user.paste("quality");
    await user.click(screen.getByRole("button", { name: /^Añadir$/i }));
    expect(screen.getByText(/ya está añadida/i)).toBeInTheDocument();

    await user.clear(tagInput);
    await user.paste("Candidato");
    await user.keyboard("{Enter}");
    expect(screen.getByText("#Quality")).toBeInTheDocument();
    expect(screen.getByText("#Candidato")).toBeInTheDocument();

    // 4. Añadir enlace inseguro http:// y javascript: -> error Zod inline
    await user.click(screen.getByRole("button", { name: /Añadir enlace/i }));
    const linkLabelInput = screen.getByLabelText(/Etiqueta del enlace 1/i);
    const linkUrlInput = screen.getByLabelText(/URL del enlace 1/i);
    await user.click(linkLabelInput);
    await user.paste("Morningstar");
    await user.click(linkUrlInput);
    await user.paste("javascript:alert(1)");

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    expect(
      await screen.findByText(/Debe ser una URL válida que empiece por https:\/\//i),
    ).toBeInTheDocument();
    expect(terInput).toHaveAttribute("aria-invalid", "true");
    expect(aumInput).toHaveAttribute("aria-invalid", "true");
    expect(dividendYieldInput).toHaveAttribute("aria-invalid", "true");
    expect(linkUrlInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();

    // Probar http:// (también rechazado)
    await user.clear(linkUrlInput);
    await user.click(linkUrlInput);
    await user.paste("http://morningstar.es/fund");
    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    expect(
      await screen.findByText(/Debe ser una URL válida que empiece por https:\/\//i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // 5. Corregir TER (1,04 -> 104 bps), AUM (29.450 -> 29450), dividendo (1,85 -> 185 bps) y URL a https://
    await user.clear(terInput);
    await user.click(terInput);
    await user.paste("1,04");
    await user.clear(aumInput);
    await user.click(aumInput);
    await user.paste("29.450");
    await user.clear(dividendYieldInput);
    await user.click(dividendYieldInput);
    await user.paste("1,85");
    await user.clear(linkUrlInput);
    await user.click(linkUrlInput);
    await user.paste(
      "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000LK2Q",
    );

    const safeAnchor = screen.getByRole("link", {
      name: /Abrir enlace 1 en nueva pestaña/i,
    });
    expect(safeAnchor).toHaveAttribute(
      "href",
      "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000LK2Q",
    );
    expect(safeAnchor).toHaveAttribute("target", "_blank");
    expect(safeAnchor).toHaveAttribute("rel", "noopener noreferrer");

    const descriptionInput = screen.getByLabelText(/^Descripción$/i);
    await user.click(descriptionInput);
    await user.paste("Renta variable global de calidad.");

    const notesInput = screen.getByLabelText(/Notas personales/i);
    await user.click(notesInput);
    await user.paste("Seguir consistencia en mercados bajistas.");

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Fundsmith Equity T EUR",
        isin: "LU0690375182",
        ticker: "FSEQ",
        yahooTicker: "0P0000T79M.F",
        morningstarId: "F00000LK2Q",
        type: "fund",
        assetManager: "Fundsmith",
        category: "RV Global Cap. Grande Blend",
        aumMillions: 29450,
        aumCurrency: "EUR",
        dividendYieldBps: 185,
        terBps: 104,
        benchmarkInstrumentId: MSCI_ID,
        benchmarkLabel: null,
        linkedVehicleId: null,
        description: "Renta variable global de calidad.",
        notes: "Seguir consistencia en mercados bajistas.",
        links: [
          {
            provider: "morningstar",
            label: "Morningstar",
            url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000LK2Q",
          },
        ],
        tags: ["Quality", "Candidato"],
      });
    });
  });

  it("precarga datos en modo edición, aplica límites (15 etiquetas, 10 enlaces) y permite quitar etiquetas", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const fifteenTags = Array.from({ length: 15 }, (_, idx) => `Tag ${idx + 1}`);
    const tenLinks = Array.from({ length: 10 }, (_, idx) => ({
      id: `00000000-0000-4000-8000-0000000000${String(idx + 1).padStart(2, "0")}`,
      provider: "other" as const,
      label: `Enlace ${idx + 1}`,
      url: `https://example.com/${idx + 1}`,
      sortOrder: idx,
    }));

    renderWithQueryClient(
      <WatchlistFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={{ ...SAMPLE_FUND, tags: fifteenTags, links: tenLinks }}
        benchmarkOptions={[SAMPLE_MSCI]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText(/Nombre del instrumento/i)).toHaveValue(
      "Fidelity MSCI World Index Fund",
    );
    expect(screen.getByLabelText(/TER anual/i)).toHaveValue("0,12");
    expect(screen.getByText("15/15")).toBeInTheDocument();
    expect(screen.getByText("10/10")).toBeInTheDocument();

    // Botón añadir enlace deshabilitado al llegar a 10
    expect(
      screen.getByRole("button", { name: /Añadir enlace/i }),
    ).toBeDisabled();

    // Intentar añadir etiqueta 16 -> bloqueado
    const tagInput = screen.getByLabelText(/Añadir etiqueta/i);
    await user.type(tagInput, "Extra");
    await user.click(screen.getByRole("button", { name: /^Añadir$/i }));
    expect(screen.getByText(/Máximo 15 etiquetas/i)).toBeInTheDocument();

    // Quitar una etiqueta y guardar
    await user.click(
      screen.getByRole("button", { name: /Quitar etiqueta Tag 15/i }),
    );
    expect(screen.getByText("14/15")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Guardar instrumento" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          terBps: 12,
          linkedVehicleId: VEHICLE_ID,
          tags: fifteenTags.slice(0, 14),
        }),
      );
    });
  });

  it("impide vincular vehículo de cartera si el tipo seleccionado es Índice de referencia", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <WatchlistFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_SP500_INDEX}
        benchmarkOptions={[SAMPLE_MSCI, SAMPLE_SP500_INDEX]}
        onSubmit={onSubmit}
      />,
    );

    // Vínculo con cartera deshabilitado para índices
    expect(
      screen.getByLabelText(/Vínculo informativo con Cartera/i),
    ).toBeDisabled();

    // El selector de benchmark no debe ofrecer el propio índice S&P 500
    await user.click(screen.getByLabelText(/Índice de referencia/i));
    expect(
      await screen.findByRole("option", {
        name: "MSCI World (EUR, Acumulación)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "S&P 500 Net EUR" }),
    ).not.toBeInTheDocument();
  });

  it("no borra lo tecleado por el usuario cuando benchmarkOptions llega de forma asíncrona tras abrir el drawer", async () => {
    const user = userEvent.setup({ delay: null });
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <WatchlistFormDrawer
          open={true}
          onOpenChange={vi.fn()}
          benchmarkOptions={[]}
          onSubmit={onSubmit}
        />
      </QueryClientProvider>,
    );

    const nameInput = screen.getByLabelText(/Nombre del instrumento/i);
    await user.type(nameInput, "Robeco Global Premium");
    expect(nameInput).toHaveValue("Robeco Global Premium");

    // Simular llegada asíncrona de fullHistoryQuery con MSCI World
    rerender(
      <QueryClientProvider client={queryClient}>
        <WatchlistFormDrawer
          open={true}
          onOpenChange={vi.fn()}
          benchmarkOptions={[SAMPLE_MSCI, SAMPLE_SP500_INDEX]}
          onSubmit={onSubmit}
        />
      </QueryClientProvider>,
    );

    // El nombre tecleado NO debe haberse borrado y el benchmark por defecto queda aplicado
    expect(screen.getByLabelText(/Nombre del instrumento/i)).toHaveValue(
      "Robeco Global Premium",
    );

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Robeco Global Premium",
          benchmarkInstrumentId: MSCI_ID,
        }),
      );
    });
  });
});
