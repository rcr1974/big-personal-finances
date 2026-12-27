import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type { PreviewWatchlistYahooProfileResponseDto } from "@/shared/contracts/profile-enrichment.contract";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { WatchlistFormDrawer } from "@/ui/features/watchlist/WatchlistFormDrawer";
import { WatchlistYahooProfileDialog } from "@/ui/features/watchlist/yahoo-profile/WatchlistYahooProfileDialog";
import { buildSelectedProfileUpdatePatch } from "@/ui/features/watchlist/yahoo-profile/watchlist-yahoo-profile.helpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_PREVIEW: PreviewWatchlistYahooProfileResponseDto = {
  yahooTicker: "VWCE.DE",
  shortName: "Vanguard FTSE All-World UCITS ETF",
  currency: "EUR",
  availableCount: 5,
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
      currentDisplay: "ETF global de acumulación",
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

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("WatchlistYahooProfileDialog", () => {
  it("preselecciona solo campos vacíos, deshabilita Sin dato, gestiona Solo vacíos / Marcar disponibles / Desmarcar y aplica selección", async () => {
    const user = userEvent.setup();
    const onApplySelected = vi.fn<
      (
        selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
        proposedPatch: PreviewWatchlistYahooProfileResponseDto["proposedPatch"],
      ) => Promise<void>
    >(async () => {});
    const deferred: { resolve?: (res: Response) => void } = {};
    const pending = new Promise<Response>((resolve) => {
      deferred.resolve = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => pending),
    );

    renderWithQueryClient(
      <WatchlistYahooProfileDialog
        open={true}
        onOpenChange={vi.fn()}
        yahooTicker="VWCE.DE"
        instrumentName="Vanguard FTSE All-World UCITS ETF"
        onApplySelected={onApplySelected}
      />,
    );

    // Estado Loading
    expect(screen.getByText("Completar ficha desde Yahoo")).toBeInTheDocument();
    expect(screen.getByText("VWCE.DE")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();

    // Resolver respuesta
    deferred.resolve?.(createJsonResponse(SAMPLE_PREVIEW));

    expect(
      await screen.findByText(/5 de 6 campos disponibles · 3 seleccionados/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Solo se premarcan los campos vacíos/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Las notas personales, etiquetas y enlaces no se modifican/i),
    ).toBeInTheDocument();

    const assetManagerCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar Gestora/i,
    });
    const categoryCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar Categoría/i,
    });
    const terCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar TER anual/i,
    });
    const aumCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar Patrimonio \(AUM\)/i,
    });
    const yieldCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar Rentabilidad por dividendo/i,
    });
    const descCheckbox = screen.getByRole("checkbox", {
      name: /Seleccionar Descripción/i,
    });

    expect(assetManagerCheckbox).not.toBeChecked();
    expect(descCheckbox).not.toBeChecked();
    expect(categoryCheckbox).toBeChecked();
    expect(terCheckbox).toBeChecked();
    expect(aumCheckbox).toBeChecked();
    expect(yieldCheckbox).toBeDisabled();
    expect(screen.getByText("No disponible en Yahoo")).toBeInTheDocument();

    // Marcar disponibles -> 5 seleccionados
    await user.click(
      screen.getByRole("button", { name: "Marcar disponibles" }),
    );
    expect(
      screen.getByText(/5 de 6 campos disponibles · 5 seleccionados/i),
    ).toBeInTheDocument();
    expect(assetManagerCheckbox).toBeChecked();
    expect(descCheckbox).toBeChecked();
    expect(yieldCheckbox).toBeDisabled();

    // Desmarcar -> 0 seleccionados y CTA deshabilitado
    await user.click(screen.getByRole("button", { name: "Desmarcar" }));
    expect(
      screen.getByRole("button", { name: /Aplicar 0 campos seleccionados/i }),
    ).toBeDisabled();

    // Solo vacíos -> vuelve a 3 seleccionados
    await user.click(screen.getByRole("button", { name: "Solo vacíos" }));
    const applyButton = screen.getByRole("button", {
      name: /Aplicar 3 campos seleccionados/i,
    });
    expect(applyButton).toBeEnabled();

    await user.click(applyButton);

    await waitFor(() => {
      expect(onApplySelected).toHaveBeenCalledTimes(1);
    });
    const firstCall = onApplySelected.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (firstCall === undefined) {
      return;
    }
    const [selectedKeys, proposedPatch] = firstCall;
    expect([...selectedKeys].sort()).toEqual(["aum", "category", "terBps"]);
    const patch = buildSelectedProfileUpdatePatch(selectedKeys, proposedPatch);
    expect(patch).toEqual({
      category: "RV Global Cap. Grande Blend",
      terBps: 22,
      aumMillions: 29450,
      aumCurrency: "EUR",
    });
    expect("notes" in patch).toBe(false);
    expect("tags" in patch).toBe(false);
    expect("links" in patch).toBe(false);
  });

  it("muestra error de API con botón Reintentar y estado Empty cuando Yahoo no ofrece metadatos", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => {
        attempt += 1;
        if (attempt === 1) {
          return createJsonResponse(
            {
              code: "MARKET_DATA_UNAVAILABLE",
              message: "Yahoo Finance no respondió a tiempo.",
            },
            502,
          );
        }
        return createJsonResponse({
          ...SAMPLE_PREVIEW,
          availableCount: 0,
          fields: SAMPLE_PREVIEW.fields.map((field) => ({
            ...field,
            yahooDisplay: null,
            status: "unavailable" as const,
            selectable: false,
            defaultSelected: false,
          })),
        });
      }),
    );

    renderWithQueryClient(
      <WatchlistYahooProfileDialog
        open={true}
        onOpenChange={vi.fn()}
        yahooTicker="VWCE.DE"
        instrumentName="Vanguard FTSE All-World UCITS ETF"
        onApplySelected={vi.fn()}
      />,
    );

    expect(
      await screen.findByText("Yahoo Finance no respondió a tiempo."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText(
        /Yahoo no tiene metadatos disponibles para este ticker/i,
      ),
    ).toBeInTheDocument();
  });

  it("desde WatchlistFormDrawer envía currentValues en vivo y vuelca solo campos vacíos sin sobrescribir gestora manual ni notas/etiquetas/enlaces", async () => {
    const user = userEvent.setup({ delay: null });
    const onSubmit = vi.fn(async () => {});
    let capturedPreviewBody: Record<string, unknown> | null = null;

    const existingInstrument: WatchlistInstrumentDto = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Vanguard FTSE All-World UCITS ETF",
      isin: "IE00BK5BQT80",
      ticker: "VWCE",
      yahooTicker: "VWCE.DE",
      morningstarId: null,
      type: "etf",
      assetManager: "Vanguard Group",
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
      benchmarkKey: null,
      isBenchmark: false,
      description: "ETF global de acumulación",
      notes: "Nota personal intocable",
      links: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          provider: "justetf",
          label: "JustETF",
          url: "https://www.justetf.com/en/etf-profile.html?isin=IE00BK5BQT80",
          sortOrder: 0,
        },
      ],
      tags: ["Core"],
      annualYearsCount: 0,
      monthlyRecordsCount: 0,
      firstYear: null,
      lastYear: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.startsWith("/api/vehicles")) {
          return createJsonResponse({
            vehicles: [],
            totalActiveValueCents: 0,
            availableInstitutions: [],
          } satisfies ListVehiclesResponseDto);
        }
        if (url === "/api/market-data/yahoo/profile/preview") {
          capturedPreviewBody = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse(SAMPLE_PREVIEW);
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderWithQueryClient(
      <WatchlistFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={existingInstrument}
        benchmarkOptions={[]}
        onSubmit={onSubmit}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Completar ficha desde Yahoo/i }),
    );

    expect(
      await screen.findByText(/5 de 6 campos disponibles · 3 seleccionados/i),
    ).toBeInTheDocument();
    expect(capturedPreviewBody).toEqual(
      expect.objectContaining({
        yahooTicker: "VWCE.DE",
        instrumentId: existingInstrument.id,
        currentValues: expect.objectContaining({
          assetManager: "Vanguard Group",
          category: null,
          terBps: null,
        }),
      }),
    );

    await user.click(
      screen.getByRole("button", { name: /Aplicar 3 campos seleccionados/i }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/^Categoría$/i)).toHaveValue(
        "RV Global Cap. Grande Blend",
      );
    });
    expect(screen.getByLabelText(/TER anual/i)).toHaveValue("0,22");
    expect(screen.getByLabelText(/Patrimonio \(AUM\)/i)).toHaveValue("29450");
    expect(screen.getByLabelText(/Divisa AUM/i)).toHaveValue("EUR");
    // Gestora manual y notas intactas
    expect(screen.getByLabelText(/Gestora \/ Emisor/i)).toHaveValue(
      "Vanguard Group",
    );
    expect(screen.getByLabelText(/Notas personales/i)).toHaveValue(
      "Nota personal intocable",
    );
  });
});
