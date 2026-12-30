import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type {
  GetInstrumentXRayResponseDto,
  InstrumentXRaySnapshotDto,
  XRayHolding,
} from "@/shared/contracts/xray.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { VehicleXRayCompositionCard } from "@/ui/features/portfolio/xray/VehicleXRayCompositionCard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const SNAPSHOT_ID = "99999999-9999-4999-8999-999999999999";

const SAMPLE_VEHICLE: VehicleDto = {
  id: VEHICLE_ID,
  name: "Fidelity MSCI World Index Fund",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: "0P0000YX7N.F",
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3000000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: "liquid_growth",
  kidRiskLevel: 4,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

function buildTwelveHoldings(): XRayHolding[] {
  return [
    { symbol: "AAPL", name: "Apple Inc.", weightBps: 412, source: "yahoo", yahooWeightBps: null },
    { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 385, source: "yahoo", yahooWeightBps: null },
    { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 390, source: "manual_override", yahooWeightBps: 378 },
    { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 234, source: "yahoo", yahooWeightBps: null },
    { symbol: "META", name: "Meta Platforms Inc.", weightBps: 162, source: "yahoo", yahooWeightBps: null },
    { symbol: "GOOGL", name: "Alphabet Inc.", weightBps: 150, source: "yahoo", yahooWeightBps: null },
    { symbol: "TSLA", name: "Tesla Inc.", weightBps: 140, source: "yahoo", yahooWeightBps: null },
    { symbol: "AVGO", name: "Broadcom Inc.", weightBps: 130, source: "yahoo", yahooWeightBps: null },
    { symbol: "JPM", name: "JPMorgan Chase", weightBps: 125, source: "yahoo", yahooWeightBps: null },
    { symbol: "LLY", name: "Eli Lilly", weightBps: 120, source: "manual", yahooWeightBps: null },
    { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 115, source: "manual", yahooWeightBps: null },
    { symbol: "NOVO-B.CO", name: "Novo Nordisk A/S", weightBps: 108, source: "manual", yahooWeightBps: null },
  ];
}

function buildSnapshot(
  overrides?: Partial<InstrumentXRaySnapshotDto>,
): InstrumentXRaySnapshotDto {
  const holdings = overrides?.topHoldings ?? buildTwelveHoldings();
  const totalBps =
    overrides?.totalHoldingsWeightBps ??
    holdings.reduce((sum, item) => sum + item.weightBps, 0);

  return {
    id: SNAPSHOT_ID,
    scope: "vehicle",
    instrumentId: VEHICLE_ID,
    targetId: VEHICLE_ID,
    yahooTicker: SAMPLE_VEHICLE.yahooTicker,
    coverageStatus: "full",
    assetAllocation: { stockBps: 9840, bondBps: null, cashBps: 110, otherBps: 50 },
    assetAllocationSource: "yahoo",
    valuation: {
      peHundredths: 1950,
      pbHundredths: 310,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
    },
    topHoldings: holdings,
    sectorWeights: [
      { sector: "technology", weightBps: 2480 },
      { sector: "financial_services", weightBps: 1620 },
      { sector: "healthcare", weightBps: 1090 },
      { sector: "industrials", weightBps: 980 },
    ],
    sectorWeightsSource: "yahoo",
    compositionOrigin: "hybrid",
    totalHoldingsWeightBps: totalBps,
    hasWeightOverflow: totalBps > 10000,
    fetchedAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

function buildXRayResponse(
  snapshot: InstrumentXRaySnapshotDto | null,
): GetInstrumentXRayResponseDto {
  return {
    scope: "vehicle",
    instrumentId: VEHICLE_ID,
    instrumentName: SAMPLE_VEHICLE.name,
    yahooTicker: SAMPLE_VEHICLE.yahooTicker,
    snapshot,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderCard(props?: {
  vehicle?: VehicleDto | null;
  isVehicleLoading?: boolean;
  isArchived?: boolean;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <VehicleXRayCompositionCard
        vehicle={props?.vehicle !== undefined ? props.vehicle : SAMPLE_VEHICLE}
        isVehicleLoading={props?.isVehicleLoading ?? false}
        isArchived={props?.isArchived ?? false}
      />
      <Toaster />
    </QueryClientProvider>,
  );
}

describe("VehicleXRayCompositionCard", () => {
  it("muestra estado Loading estructurado mientras carga la composición", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));

    renderCard();

    expect(
      screen.getByRole("status", { name: "Cargando composición del vehículo" }),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => {
        attempts += 1;
        if (attempts === 1) {
          return jsonResponse(
            { code: "INTERNAL_ERROR", message: "Error al leer el snapshot X-Ray" },
            500,
          );
        }
        return jsonResponse(buildXRayResponse(buildSnapshot()));
      }),
    );

    renderCard();

    expect(
      await screen.findByText("Error al leer el snapshot X-Ray"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByText("Cobertura completa (híbrida)"),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty con CTA manual que abre XRayCompositionEditorDrawer", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return jsonResponse({ items: [] });
        }
        return jsonResponse(buildXRayResponse(null));
      }),
    );

    renderCard();

    const ctaButton = await screen.findByRole("button", {
      name: /Añadir composición manual/i,
    });
    expect(ctaButton).toBeInTheDocument();

    await user.click(ctaButton);
    expect(
      await screen.findByRole("heading", { name: "Editar composición (X-Ray)" }),
    ).toBeInTheDocument();
  });

  it("muestra cabecera híbrida, banda resumen 3 columnas, tabla con 10 filas y toggle 'Ver las 12 posiciones'", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        jsonResponse(buildXRayResponse(buildSnapshot())),
      ),
    );

    renderCard();

    expect(
      await screen.findByText("Composición del vehículo (X-Ray)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Cobertura completa (híbrida)")).toBeInTheDocument();

    // Banda resumen 3 columnas
    expect(screen.getByText(/98,40% Renta variable/i)).toBeInTheDocument();
    expect(screen.getByText(/Tecnología 24,80%/i)).toBeInTheDocument();
    expect(screen.getByText(/12 posiciones · 24,71% del total/i)).toBeInTheDocument();
    expect(screen.getByText("8 Yahoo · 4 Manuales")).toBeInTheDocument();

    // Inicialmente 10 filas visibles; la 11 y 12 ocultas hasta pulsar el toggle
    expect(screen.getByText("Apple Inc.")).toBeInTheDocument();
    expect(screen.getByText("Editado")).toBeInTheDocument();
    expect(screen.queryByText("ASML Holding N.V.")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Ver las 12 posiciones/i }),
    );
    expect(screen.getByText("ASML Holding N.V.")).toBeInTheDocument();
    expect(screen.getByText("Novo Nordisk A/S")).toBeInTheDocument();
  });

  it("muestra aviso ámbar si hasWeightOverflow es true y permite actualizar desde Yahoo y editar", async () => {
    const user = userEvent.setup();
    let currentSnapshot = buildSnapshot({
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 6000, source: "yahoo", yahooWeightBps: null },
        { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 4700, source: "manual", yahooWeightBps: null },
      ],
      totalHoldingsWeightBps: 10700,
      hasWeightOverflow: true,
    });

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/instruments/xray-known-holdings")) {
        return jsonResponse({ items: [] });
      }
      if (url.includes("/api/market-data/yahoo/xray/refresh") && init?.method === "POST") {
        currentSnapshot = buildSnapshot({
          topHoldings: [
            { symbol: "AAPL", name: "Apple Inc.", weightBps: 425, source: "yahoo", yahooWeightBps: null },
            { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 115, source: "manual", yahooWeightBps: null },
          ],
          totalHoldingsWeightBps: 540,
          hasWeightOverflow: false,
        });
        return jsonResponse(buildXRayResponse(currentSnapshot));
      }
      return jsonResponse(buildXRayResponse(currentSnapshot));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCard();

    expect(
      await screen.findByText(/La suma de posiciones supera el 100,00%/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Actualizar desde Yahoo/i }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText(/La suma de posiciones supera el 100,00%/i),
      ).not.toBeInTheDocument();
    });

    const refreshCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/api/market-data/yahoo/xray/refresh"),
    );
    expect(JSON.parse(String(refreshCall?.[1]?.body))).toEqual({
      scope: "vehicle",
      instrumentId: VEHICLE_ID,
      yahooTicker: "0P0000YX7N.F",
      saveYahooTicker: false,
      resetManual: false,
    });

    await user.click(screen.getByRole("button", { name: /Editar composición/i }));
    expect(
      await screen.findByRole("heading", { name: "Editar composición (X-Ray)" }),
    ).toBeInTheDocument();
  });
});
