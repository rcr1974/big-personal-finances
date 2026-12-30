import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetVehicleDetailResponseDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { VehicleDetailPage } from "@/ui/features/portfolio/VehicleDetailPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";

const SAMPLE_VEHICLE: VehicleDto = {
  id: VEHICLE_ID,
  name: "Fidelity MSCI World Index Fund",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: "0P000185P2.F",
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3000000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  infoUpdatedAt: "2026-11-30T10:00:00.000Z",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const VALUATION_NOV: ValuationDto = {
  id: "33333333-3333-4333-8333-333333333333",
  vehicleId: VEHICLE_ID,
  yearMonth: "2026-11",
  totalValueCents: 4622000,
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  monthlyChangeCents: 122000,
  monthlyChangeRatio: 0.027111,
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const SAMPLE_TX: TransactionDto = {
  id: "44444444-4444-4444-8444-444444444444",
  date: "2026-10-15",
  yearMonth: "2026-10",
  type: "buy",
  sourceAccountId: ACCOUNT_ID,
  sourceAccountName: "Cuenta Nómina",
  targetAccountId: null,
  targetAccountName: null,
  sourceVehicleId: null,
  sourceVehicleName: null,
  targetVehicleId: VEHICLE_ID,
  targetVehicleName: SAMPLE_VEHICLE.name,
  amountCents: 850000,
  isFullLiquidation: false,
  notes: "Aportación mensual",
  createdAt: "2026-10-15T10:00:00.000Z",
};

function buildDetail(
  overrides?: Partial<GetVehicleDetailResponseDto>,
): GetVehicleDetailResponseDto {
  return {
    asOfMonth: "2026-11",
    range: "1y",
    position: {
      vehicle: SAMPLE_VEHICLE,
      currentValueCents: 4622000,
      netContributedCents: 3850000,
      gainLossCents: 772000,
      gainLossRatio: 0.200519,
      weightRatio: 0.59,
      isEstimated: false,
      lastValuationMonth: "2026-11",
    },
    vehicleHistory: [
      {
        yearMonth: "2026-10",
        totalValueCents: 4500000,
        netContributedCents: 3850000,
        gainLossCents: 650000,
        gainLossRatio: 0.168831,
        isEstimated: false,
        monthlyChangeCents: null,
      },
      {
        yearMonth: "2026-11",
        totalValueCents: 4622000,
        netContributedCents: 3850000,
        gainLossCents: 772000,
        gainLossRatio: 0.200519,
        isEstimated: false,
        monthlyChangeCents: 122000,
      },
    ],
    valuations: [VALUATION_NOV],
    transactions: [SAMPLE_TX],
    ...overrides,
  };
}

function buildEmptyXRayResponse(): GetInstrumentXRayResponseDto {
  return {
    scope: "vehicle",
    instrumentId: VEHICLE_ID,
    instrumentName: SAMPLE_VEHICLE.name,
    yahooTicker: SAMPLE_VEHICLE.yahooTicker,
    snapshot: null,
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderVehicleDetailPage(vehicleId = VEHICLE_ID) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/portfolio/${vehicleId}`]}>
        <Routes>
          <Route path="/portfolio/:id" element={<VehicleDetailPage />} />
          <Route path="/portfolio" element={<div>Lista de Cartera</div>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("VehicleDetailPage", () => {
  it("muestra estado Loading mientras carga el detalle del vehículo", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );

    renderVehicleDetailPage();

    expect(
      screen.getAllByRole("status", { name: "Cargando indicador" }),
    ).toHaveLength(3);
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
  });

  it("muestra estado dedicado 404 'Vehículo no encontrado' con enlace de vuelta a /portfolio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse(
          {
            code: "NOT_FOUND",
            message: "Vehículo no encontrado",
          },
          404,
        ),
      ),
    );

    renderVehicleDetailPage();

    expect(
      await screen.findByText("Vehículo no encontrado"),
    ).toBeInTheDocument();
    const backLink = screen.getByRole("link", { name: /Volver a cartera/i });
    expect(backLink).toHaveAttribute("href", "/portfolio");
  });

  it("muestra estado Error genérico con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let detailAttempts = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      detailAttempts += 1;
      if (detailAttempts === 1) {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Fallo temporal al cargar la ficha",
          },
          500,
        );
      }
      return createJsonResponse(buildDetail());
    });
    vi.stubGlobal("fetch", fetchMock);

    renderVehicleDetailPage();

    expect(
      await screen.findByText("Fallo temporal al cargar la ficha"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
      }),
    ).toBeInTheDocument();
  });

  it("renderiza breadcrumb, KPIs individuales, Gráfica 4, historial de valoraciones y movimientos vinculados", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(
        typeof input === "string" ? input : input.toString(),
        "http://localhost",
      );
      if (url.pathname.endsWith("/xray")) {
        return createJsonResponse(buildEmptyXRayResponse());
      }
      if (url.pathname.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      const range = (url.searchParams.get("range") ?? "1y") as
        | "6m"
        | "1y"
        | "all";
      return createJsonResponse(buildDetail({ range }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderVehicleDetailPage();

    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cartera/i })).toHaveAttribute(
      "href",
      "/portfolio",
    );
    expect(screen.getByText("IE00BYX5NX33")).toBeInTheDocument();
    expect(screen.getByText(/Yahoo:\s*0P000185P2\.F/i)).toBeInTheDocument();
    expect(screen.getByText("Histórico del vehículo")).toBeInTheDocument();

    // KPIs y valoraciones
    expect(screen.getAllByText("46.220,00 €").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("+7.720,00 €")).toBeInTheDocument();
    expect(screen.getByText("+20,1%")).toBeInTheDocument();
    expect(screen.getByText("Noviembre 2026")).toBeInTheDocument();
    expect(screen.getByText("+1.220,00 €")).toBeInTheDocument();

    // Movimientos vinculados con TransactionTypeBadge
    expect(screen.getByText("15/10/2026")).toBeInTheDocument();
    expect(screen.getByText("Compra")).toBeInTheDocument();
    expect(screen.getByText("8.500,00 €")).toBeInTheDocument();
    expect(screen.getByText("Aportación mensual")).toBeInTheDocument();

    // Cambio de rango en Gráfica 4
    await user.click(screen.getByRole("button", { name: "6M" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([callUrl]) =>
          String(callUrl).includes("range=6m"),
        ),
      ).toBe(true);
    });
  });

  it("muestra estado Empty de valoraciones con CTA '+ Registrar primera valoración' y permite editar/eliminar valoraciones", async () => {
    const user = userEvent.setup();
    let valuationsList: ValuationDto[] = [VALUATION_NOV];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/xray")) {
        return createJsonResponse(buildEmptyXRayResponse());
      }
      if (url.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      if (init?.method === "DELETE" && url.includes("/api/valuations/")) {
        valuationsList = [];
        return new Response(null, { status: 204 });
      }
      if (init?.method === "PUT" && url.includes("/api/valuations/")) {
        const saved: ValuationDto = {
          ...VALUATION_NOV,
          totalValueCents: 4700000,
        };
        valuationsList = [saved];
        return createJsonResponse(saved);
      }

      return createJsonResponse(
        buildDetail({
          valuations: valuationsList,
          position: {
            ...buildDetail().position,
            isEstimated: valuationsList.length === 0,
            currentValueCents: valuationsList[0]?.totalValueCents ?? 3000000,
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderVehicleDetailPage();

    expect(await screen.findByText("Noviembre 2026")).toBeInTheDocument();

    // Eliminar valoración con ConfirmDialog destructivo
    await user.click(
      screen.getByRole("button", {
        name: "Eliminar valoración de Noviembre 2026",
      }),
    );
    expect(
      await screen.findByText(/¿Eliminar valoración de Noviembre 2026\?/i),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Eliminar valoración" }),
    );

    // Ahora aparece el estado Empty con CTA '+ Registrar primera valoración'
    expect(
      await screen.findByRole("button", {
        name: /\+ Registrar primera valoración/i,
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /\+ Registrar primera valoración/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Actualizar valoración" }),
    ).toBeInTheDocument();

    const totalInput = screen.getByLabelText("Valor total actual (€)");
    await user.clear(totalInput);
    await user.type(totalInput, "47000");
    await user.tab();

    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    expect(
      (await screen.findAllByText("47.000,00 €")).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("deshabilita registrar, editar y eliminar valoraciones cuando el vehículo está archivado", async () => {
    const archivedDetail = buildDetail({
      position: {
        ...buildDetail().position,
        vehicle: {
          ...SAMPLE_VEHICLE,
          currentValueCents: 0,
          archivedAt: "2026-11-20T12:00:00.000Z",
        },
        currentValueCents: 0,
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input) => {
        const url = String(input);
        if (url.includes("/xray")) {
          return createJsonResponse(buildEmptyXRayResponse());
        }
        return createJsonResponse(archivedDetail);
      }),
    );

    renderVehicleDetailPage();

    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/vehículo archivado/i),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /Registrar valoración/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: "Editar valoración de Noviembre 2026",
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: "Eliminar valoración de Noviembre 2026",
      }),
    ).toBeDisabled();
  });

  it("integra la tarjeta Composición del vehículo (X-Ray) debajo del histórico y permite abrir el editor", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return createJsonResponse({ items: [] });
        }
        if (url.includes("/xray")) {
          return createJsonResponse({
            ...buildEmptyXRayResponse(),
            snapshot: {
              id: "99999999-9999-4999-8999-999999999999",
              scope: "vehicle",
              instrumentId: VEHICLE_ID,
              targetId: VEHICLE_ID,
              yahooTicker: SAMPLE_VEHICLE.yahooTicker,
              coverageStatus: "full",
              assetAllocation: { stockBps: 10000, bondBps: null, cashBps: null, otherBps: null },
              assetAllocationSource: "manual",
              valuation: {
                peHundredths: null,
                pbHundredths: null,
                peCategoryHundredths: null,
                pbCategoryHundredths: null,
              },
              topHoldings: [
                { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 10000, source: "manual", yahooWeightBps: null },
              ],
              sectorWeights: [{ sector: "technology", weightBps: 10000 }],
              sectorWeightsSource: "manual",
              compositionOrigin: "manual",
              totalHoldingsWeightBps: 10000,
              hasWeightOverflow: false,
              fetchedAt: null,
              updatedAt: "2026-12-20T10:00:00.000Z",
            },
          } satisfies GetInstrumentXRayResponseDto);
        }
        if (url.includes("/api/settings/catalog-options")) {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        return createJsonResponse(buildDetail());
      }),
    );

    renderVehicleDetailPage();

    const historyHeading = await screen.findByText("Histórico del vehículo");
    const xrayHeading = await screen.findByText("Composición del vehículo (X-Ray)");
    const valuationsHeading = screen.getByText("Historial de valoraciones");

    expect(
      historyHeading.compareDocumentPosition(xrayHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      xrayHeading.compareDocumentPosition(valuationsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(screen.getByText("ASML Holding N.V.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Editar composición/i }));
    expect(
      await screen.findByRole("heading", { name: "Editar composición (X-Ray)" }),
    ).toBeInTheDocument();
  });
});
