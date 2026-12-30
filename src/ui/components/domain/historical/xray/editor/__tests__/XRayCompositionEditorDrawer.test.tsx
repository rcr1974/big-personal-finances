import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetInstrumentXRayResponseDto,
  InstrumentXRaySnapshotDto,
  ListKnownXRayHoldingsResponseDto,
  PreviewYahooXRayResponseDto,
} from "@/shared/contracts/xray.contract";
import { XRayCompositionEditorDrawer } from "@/ui/components/domain/historical/xray/editor/XRayCompositionEditorDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const SNAPSHOT_ID = "22222222-2222-4222-8222-222222222222";

const HYBRID_SNAPSHOT: InstrumentXRaySnapshotDto = {
  id: SNAPSHOT_ID,
  scope: "vehicle",
  instrumentId: VEHICLE_ID,
  targetId: VEHICLE_ID,
  yahooTicker: "0P0000YX7N.F",
  coverageStatus: "full",
  assetAllocation: {
    stockBps: 9850,
    bondBps: 0,
    cashBps: 150,
    otherBps: 0,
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
    {
      symbol: "MSFT",
      name: "Microsoft Corp.",
      weightBps: 390,
      source: "manual_override",
      yahooWeightBps: 378,
    },
    {
      symbol: "ASML",
      name: "ASML Holding N.V.",
      weightBps: 115,
      source: "manual",
      yahooWeightBps: null,
    },
  ],
  sectorWeights: [
    { sector: "technology", weightBps: 2480 },
    { sector: "financial_services", weightBps: 1620 },
  ],
  sectorWeightsSource: "yahoo",
  compositionOrigin: "hybrid",
  totalHoldingsWeightBps: 917,
  hasWeightOverflow: false,
  fetchedAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

const KNOWN_HOLDINGS_DTO: ListKnownXRayHoldingsResponseDto = {
  items: [
    { symbol: "NOVO-B.CO", name: "Novo Nordisk A/S", instrumentsCount: 2 },
    { symbol: "NOVN.SW", name: "Novartis AG", instrumentsCount: 1 },
    { symbol: "AAPL", name: "Apple Inc.", instrumentsCount: 3 },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildSavedResponse(
  snapshotOverrides?: Partial<InstrumentXRaySnapshotDto>,
): GetInstrumentXRayResponseDto {
  return {
    scope: "vehicle",
    instrumentId: VEHICLE_ID,
    instrumentName: "Fidelity MSCI World Index Fund",
    yahooTicker: "0P0000YX7N.F",
    snapshot: {
      ...HYBRID_SNAPSHOT,
      ...snapshotOverrides,
    },
  };
}

function renderWithQuery(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

function stubDefaultFetch(
  overrides?: (url: string, init?: RequestInit) => Response | null,
) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const custom = overrides?.(url, init);
    if (custom !== null && custom !== undefined) {
      return custom;
    }
    if (url.includes("/api/instruments/xray-known-holdings")) {
      return createJsonResponse(KNOWN_HOLDINGS_DTO);
    }
    if (url.endsWith(`/api/vehicles/${VEHICLE_ID}/xray`) && init?.method === "PUT") {
      return createJsonResponse(buildSavedResponse());
    }
    return createJsonResponse({ message: "Not mocked" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("XRayCompositionEditorDrawer", () => {
  it("muestra snapshot híbrido, pestañas, resumen de pesos y badges Yahoo/Editado/Manual", async () => {
    stubDefaultFetch();

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    expect(screen.getByText("Editar composición (X-Ray)")).toBeInTheDocument();
    expect(screen.getByText(/Fidelity MSCI World Index Fund/)).toBeInTheDocument();
    expect(screen.getByText("Cobertura completa")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Posiciones \(3 \/ 50\)/ })).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: /Sectores y reparto \(opcional\)/ }),
    ).toBeInTheDocument();

    expect(screen.getByText("9,17% / 100,00%")).toBeInTheDocument();
    expect(screen.getByText("1 Yahoo")).toBeInTheDocument();
    expect(screen.getByText("2 Manuales")).toBeInTheDocument();
    expect(screen.getByText("Yahoo")).toBeInTheDocument();
    expect(screen.getByText("Editado")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();
  });

  it("permite añadir posición manual con autocompletado local rellenando nombre y ticker", async () => {
    const user = userEvent.setup();
    stubDefaultFetch();

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Añadir posición/i }));
    const nameInputs = screen.getAllByLabelText("Nombre de la posición");
    const lastNameInput = nameInputs[nameInputs.length - 1]!;

    await user.click(lastNameInput);
    await user.type(lastNameInput, "Novo");

    await waitFor(() =>
      expect(
        screen.getByText(/Coincidencias en tu cartera \/ Watchlist/i),
      ).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: /Novo Nordisk A\/S/i }));

    expect(lastNameInput).toHaveValue("Novo Nordisk A/S");
    const tickerInputs = screen.getAllByLabelText("Ticker de la posición");
    expect(tickerInputs[tickerInputs.length - 1]).toHaveValue("NOVO-B.CO");
  });

  it("procesa pegado rápido CSV/texto con vista previa en vivo, tolerancia a errores y fusión sin duplicados", async () => {
    const user = userEvent.setup();
    stubDefaultFetch();

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Pegado rápido \(CSV\/texto\)/i }),
    );
    const textarea = screen.getByLabelText(/Pegado rápido de posiciones/i);

    await user.type(
      textarea,
      "ASML; ASML Holding N.V.; 1,50%\nSAP.DE; SAP SE; 0,94%\nLineaInvalida",
    );

    expect(
      screen.getByText(/2 posiciones válidas detectadas \(\+2,44%\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Línea 3:/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Añadir como manuales/i }),
    );

    // ASML se actualiza sin duplicarse (3 -> 4 filas al añadir solo SAP.DE)
    expect(
      screen.getByRole("tab", { name: /Posiciones \(4 \/ 50\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("SAP SE")).toBeInTheDocument();
  });

  it("convierte una posición Yahoo editada en Editado y permite restaurar su valor original de Yahoo", async () => {
    const user = userEvent.setup();
    stubDefaultFetch();

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    const weightInputs = screen.getAllByLabelText("Peso porcentual");
    const appleWeight = weightInputs[0]!;
    await user.clear(appleWeight);
    await user.type(appleWeight, "5,00");

    // Ahora Apple pasa a Editado (hay 2 badges Editado: Apple y Microsoft)
    expect(screen.getAllByText("Editado")).toHaveLength(2);

    const restoreAppleBtn = screen.getByRole("button", {
      name: /Restaurar Yahoo \(4,12%\)/i,
    });
    await user.click(restoreAppleBtn);

    expect(appleWeight).toHaveValue("4,12");
    expect(screen.getAllByText("Editado")).toHaveLength(1);
    expect(screen.getByText("Yahoo")).toBeInTheDocument();
  });

  it("aplica el atajo 100% este valor y guarda correctamente por PUT", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    let capturedBody: unknown = null;
    stubDefaultFetch((url, init) => {
      if (url.endsWith(`/api/vehicles/${VEHICLE_ID}/xray`) && init?.method === "PUT") {
        capturedBody = JSON.parse(String(init.body));
        return createJsonResponse(buildSavedResponse());
      }
      return null;
    });

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="ASML Holding N.V."
        yahooTicker="ASML.AS"
        snapshot={null}
        onSaved={onSaved}
      />,
    );

    await user.click(screen.getByRole("button", { name: /100% este valor/i }));
    expect(screen.getByText("100,00% / 100,00%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Guardar composición/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(capturedBody).toMatchObject({
      topHoldings: [
        {
          name: "ASML Holding N.V.",
          symbol: "ASML.AS",
          weightBps: 10000,
          source: "manual",
        },
      ],
    });
  });

  it("bloquea el guardado manual con error inline si las posiciones superan el 100,00%", async () => {
    const user = userEvent.setup();
    const fetchMock = stubDefaultFetch();

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fondo Global"
        yahooTicker={null}
        snapshot={{
          ...HYBRID_SNAPSHOT,
          yahooTicker: null,
          topHoldings: [
            {
              symbol: "AAPL",
              name: "Apple Inc.",
              weightBps: 6500,
              source: "manual",
              yahooWeightBps: null,
            },
            {
              symbol: "MSFT",
              name: "Microsoft Corp.",
              weightBps: 4200,
              source: "manual",
              yahooWeightBps: null,
            },
          ],
          totalHoldingsWeightBps: 10700,
          hasWeightOverflow: true,
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Guardar composición/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/100,00%/);
    const putCalls = fetchMock.mock.calls.filter(
      ([, init]) => init?.method === "PUT",
    );
    expect(putCalls).toHaveLength(0);
  });

  it("edita sectores GICS y reparto 2x2 en la pestaña opcional y permite limpiar sectores sin bloquear guardado", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;
    stubDefaultFetch((url, init) => {
      if (url.endsWith(`/api/vehicles/${VEHICLE_ID}/xray`) && init?.method === "PUT") {
        capturedBody = JSON.parse(String(init.body));
        return createJsonResponse(buildSavedResponse());
      }
      return null;
    });

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    await user.click(
      screen.getByRole("tab", { name: /Sectores y reparto \(opcional\)/ }),
    );

    expect(screen.getByText("Reparto por clase de activo")).toBeInTheDocument();
    expect(screen.getByText("Suma: 100,00%")).toBeInTheDocument();
    expect(screen.getByText("Suma: 41,00%")).toBeInTheDocument();

    // Limpiar sectores
    await user.click(screen.getByRole("button", { name: /Limpiar sectores/i }));
    expect(screen.getByText("Suma: 0,00%")).toBeInTheDocument();

    // Editar un sector GICS
    const techInput = screen.getByLabelText("Tecnología (%)");
    await user.type(techInput, "25,50");
    expect(screen.getByText("Suma: 25,50%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Guardar composición/i }));

    await waitFor(() => expect(capturedBody).not.toBeNull());
    expect(capturedBody).toMatchObject({
      sectorWeights: [{ sector: "technology", weightBps: 2550 }],
      sectorWeightsSource: "manual",
    });
  });

  it("fusiona desde Yahoo sin borrar manuales y restablece a Yahoo tras confirmación", async () => {
    const user = userEvent.setup();
    const previewDto: PreviewYahooXRayResponseDto = {
      yahooTicker: "0P0000YX7N.F",
      shortName: "Fidelity MSCI World",
      coverageStatus: "full",
      assetAllocation: { stockBps: 9900, bondBps: 0, cashBps: 100, otherBps: 0 },
      valuation: HYBRID_SNAPSHOT.valuation,
      topHoldings: [
        {
          symbol: "AAPL",
          name: "Apple Inc.",
          weightBps: 450,
          source: "yahoo",
          yahooWeightBps: null,
        },
        {
          symbol: "NVDA",
          name: "NVIDIA Corp.",
          weightBps: 380,
          source: "yahoo",
          yahooWeightBps: null,
        },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 2600 }],
      fetchedAt: "2026-12-25T10:00:00.000Z",
    };

    let refreshPayload: unknown = null;
    stubDefaultFetch((url, init) => {
      if (url.includes("/api/market-data/yahoo/xray/preview")) {
        return createJsonResponse(previewDto);
      }
      if (url.includes("/api/market-data/yahoo/xray/refresh")) {
        refreshPayload = JSON.parse(String(init?.body));
        return createJsonResponse(
          buildSavedResponse({
            topHoldings: previewDto.topHoldings,
            compositionOrigin: "yahoo",
          }),
        );
      }
      return null;
    });

    renderWithQuery(
      <XRayCompositionEditorDrawer
        open={true}
        onOpenChange={vi.fn()}
        scope="vehicle"
        targetId={VEHICLE_ID}
        instrumentName="Fidelity MSCI World Index Fund"
        yahooTicker="0P0000YX7N.F"
        snapshot={HYBRID_SNAPSHOT}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Fusionar desde Yahoo/i }),
    );

    await waitFor(() =>
      expect(screen.getByDisplayValue("NVIDIA Corp.")).toBeInTheDocument(),
    );
    // Conserva la posición manual ASML Holding N.V. y actualiza AAPL
    expect(screen.getByDisplayValue("ASML Holding N.V.")).toBeInTheDocument();
    expect(screen.getByDisplayValue("4,50")).toBeInTheDocument();

    // Restablecer a datos de Yahoo (pide confirmación)
    await user.click(
      screen.getByRole("button", { name: /Restablecer a datos de Yahoo/i }),
    );
    const dialog = screen.getByRole("dialog", {
      name: /Restablecer composición a Yahoo/i,
    });
    await user.click(
      within(dialog).getByRole("button", { name: /Restablecer a Yahoo/i }),
    );

    await waitFor(() =>
      expect(refreshPayload).toEqual({
        scope: "vehicle",
        instrumentId: VEHICLE_ID,
        yahooTicker: "0P0000YX7N.F",
        saveYahooTicker: false,
        resetManual: true,
      }),
    );
  });
});
