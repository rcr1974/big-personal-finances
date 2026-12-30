import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GetPortfolioOverviewResponseDto,
  PortfolioPositionDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { PortfolioPage } from "@/ui/features/portfolio/PortfolioPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const FUND_VEHICLE: VehicleDto = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Fidelity MSCI World Index Fund",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3850000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const ETF_VEHICLE: VehicleDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 2640000,
  currentValueCents: 3210000,
  startMonth: "2025-06",
  infoUnits: "312.5",
  infoUnitPriceCents: 10272,
  infoUpdatedAt: "2026-11-01T10:00:00.000Z",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2025-06-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const ZERO_VALUE_VEHICLE: VehicleDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Plan Pensiones Liquidado",
  isinOrTicker: "DGSFP N5138",
  yahooTicker: null,
  type: "pension_plan",
  institution: "Indexa Capital",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2024-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const ARCHIVED_VEHICLE: VehicleDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Acción Histórica",
  isinOrTicker: "NL0010273215",
  yahooTicker: null,
  type: "stock",
  institution: "Interactive Brokers",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-03",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: "2026-02-15T12:00:00.000Z",
  createdAt: "2024-03-01T10:00:00.000Z",
  updatedAt: "2026-02-15T12:00:00.000Z",
};

const FUND_POSITION: PortfolioPositionDto = {
  vehicle: FUND_VEHICLE,
  currentValueCents: 4622000,
  netContributedCents: 3850000,
  gainLossCents: 772000,
  gainLossRatio: 0.200519,
  weightRatio: 0.590143,
  isEstimated: false,
  lastValuationMonth: "2026-11",
};

const ETF_POSITION: PortfolioPositionDto = {
  vehicle: ETF_VEHICLE,
  currentValueCents: 3210000,
  netContributedCents: 2640000,
  gainLossCents: 570000,
  gainLossRatio: 0.215909,
  weightRatio: 0.409857,
  isEstimated: true,
  lastValuationMonth: "2026-10",
};

const ZERO_POSITION: PortfolioPositionDto = {
  vehicle: ZERO_VALUE_VEHICLE,
  currentValueCents: 0,
  netContributedCents: 0,
  gainLossCents: 0,
  gainLossRatio: null,
  weightRatio: 0,
  isEstimated: false,
  lastValuationMonth: "2026-11",
};

const ARCHIVED_POSITION: PortfolioPositionDto = {
  vehicle: ARCHIVED_VEHICLE,
  currentValueCents: 0,
  netContributedCents: 0,
  gainLossCents: 0,
  gainLossRatio: null,
  weightRatio: 0,
  isEstimated: false,
  lastValuationMonth: "2026-02",
};

function buildOverview(
  positions: PortfolioPositionDto[],
  overrides?: Partial<GetPortfolioOverviewResponseDto>,
): GetPortfolioOverviewResponseDto {
  return {
    asOfMonth: "2026-11",
    range: "1y",
    kpis: {
      totalValueCents: 7832000,
      netContributedCents: 6490000,
      gainLossCents: 1342000,
      gainLossRatio: 0.20678,
      hasEstimatedPositions: positions.some((p) => p.isEstimated),
    },
    positions,
    portfolioHistory: [
      {
        yearMonth: "2026-10",
        totalValueCents: 7400000,
        netContributedCents: 6490000,
        gainLossCents: 910000,
        gainLossRatio: 0.140216,
        isEstimated: false,
      },
      {
        yearMonth: "2026-11",
        totalValueCents: 7832000,
        netContributedCents: 6490000,
        gainLossCents: 1342000,
        gainLossRatio: 0.20678,
        isEstimated: true,
      },
    ],
    ...overrides,
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPortfolioPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/portfolio"]}>
        <PortfolioPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PortfolioPage", () => {
  it("muestra estados Loading (KPIs, Gráfica y TableSkeleton) mientras carga la cartera", () => {
    const pendingFetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", pendingFetch);

    renderPortfolioPage();

    expect(
      screen.getAllByRole("status", { name: "Cargando indicador" }),
    ).toHaveLength(3);
    expect(screen.getByLabelText("Cargando gráfica")).toBeInTheDocument();
    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty sin vehículos con CTA '+ Añadir primer vehículo' que abre el drawer", async () => {
    const user = userEvent.setup();
    const emptyOverview = buildOverview([], {
      kpis: {
        totalValueCents: 0,
        netContributedCents: 0,
        gainLossCents: 0,
        gainLossRatio: null,
        hasEstimatedPositions: false,
      },
      portfolioHistory: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(emptyOverview)),
    );

    renderPortfolioPage();

    expect(
      await screen.findByText("Aún no tienes vehículos en tu cartera"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /\+ Añadir primer vehículo/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Nuevo vehículo" }),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con mensaje del servidor y permite reintentar", async () => {
    const user = userEvent.setup();
    let portfolioAttempts = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/api/settings/catalog-options")) {
        return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
      }
      portfolioAttempts += 1;
      if (portfolioAttempts === 1) {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Error al consultar la cartera local",
          },
          500,
        );
      }
      return createJsonResponse(buildOverview([FUND_POSITION]));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Error al consultar la cartera local"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();
    expect(portfolioAttempts).toBe(2);
  });

  it("renderiza KPIs, Gráfica 3, tabla ampliada con enlaces a /portfolio/:id y filtros", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(
        typeof input === "string" ? input : input.toString(),
        "http://localhost",
      );
      const range = (url.searchParams.get("range") ?? "1y") as
        | "6m"
        | "1y"
        | "all";
      const includeArchived = url.searchParams.get("includeArchived") === "true";

      const positions = includeArchived
        ? [FUND_POSITION, ETF_POSITION, ARCHIVED_POSITION]
        : [FUND_POSITION, ETF_POSITION];

      return createJsonResponse(buildOverview(positions, { range }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    // KPIs globales + badge Estimado
    expect(
      await screen.findByText("Valor actual de cartera"),
    ).toBeInTheDocument();
    expect(screen.getByText("Estimado")).toBeInTheDocument();
    expect(screen.getByText("+13.420,00 €")).toBeInTheDocument();
    expect(screen.getByText("+20,7%")).toBeInTheDocument();
    expect(screen.getByText("Evolución de cartera")).toBeInTheDocument();

    // Enlace al detalle /portfolio/:id y columnas DTO
    const fundLink = screen.getByRole("link", {
      name: "Fidelity MSCI World Index Fund",
    });
    expect(fundLink).toHaveAttribute("href", `/portfolio/${FUND_VEHICLE.id}`);
    expect(screen.getByText("Est.")).toBeInTheDocument();
    expect(screen.getByText("59,0%")).toBeInTheDocument();
    expect(screen.getByText("41,0%")).toBeInTheDocument();

    // Cambio de rango temporal en Gráfica 3
    await user.click(screen.getByRole("button", { name: "6M" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([callUrl]) =>
          String(callUrl).includes("range=6m"),
        ),
      ).toBe(true);
    });

    // Filtro local por pill ETF
    await user.click(screen.getByRole("button", { name: "ETF" }));
    expect(
      screen.queryByText("Fidelity MSCI World Index Fund"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Vanguard S&P 500 UCITS ETF")).toBeInTheDocument();

    // Búsqueda sin coincidencias -> Limpiar filtros
    const searchInput = screen.getByPlaceholderText(
      "Buscar por nombre o ISIN...",
    );
    await user.type(searchInput, "inexistente");

    expect(
      await screen.findByText("Ningún vehículo coincide con los filtros"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    // Switch Mostrar archivados
    await user.click(
      screen.getByRole("switch", { name: "Mostrar archivados" }),
    );
    expect(await screen.findByText("Acción Histórica")).toBeInTheDocument();
  });

  it("permite valorar rápidamente un vehículo desde la tabla con ValuationDrawer y actualiza la cartera", async () => {
    const user = userEvent.setup();
    let updatedValue = 3210000;

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (init?.method === "PUT" && url.includes("/api/valuations/")) {
        updatedValue = 3350000;
        return createJsonResponse({
          id: "99999999-9999-4999-8999-999999999999",
          vehicleId: ETF_VEHICLE.id,
          yearMonth: "2026-11",
          totalValueCents: 3350000,
          infoUnits: "312.5",
          infoUnitPriceCents: 10272,
          monthlyChangeCents: 140000,
          monthlyChangeRatio: 0.043613,
          updatedAt: "2026-11-30T10:00:00.000Z",
        } satisfies ValuationDto);
      }

      const etfPos: PortfolioPositionDto = {
        ...ETF_POSITION,
        currentValueCents: updatedValue,
        isEstimated: updatedValue === 3210000,
      };
      return createJsonResponse(buildOverview([FUND_POSITION, etfPos]));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Vanguard S&P 500 UCITS ETF"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Valorar Vanguard S&P 500 UCITS ETF",
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Actualizar valoración" }),
    ).toBeInTheDocument();

    const totalInput = screen.getByLabelText("Valor total actual (€)");
    await user.clear(totalInput);
    await user.type(totalInput, "33500");
    await user.tab();

    await user.click(
      screen.getByRole("button", { name: "Guardar valoración" }),
    );

    expect(await screen.findByText("33.500,00 €")).toBeInTheDocument();
  });

  it("gestiona error 409 al archivar con valor > 0, archiva a 0,00 €, deshabilita eliminar con historial y reactiva archivados", async () => {
    const user = userEvent.setup();
    let zeroArchived = false;
    let deletedEtf = false;
    let reactivated = false;

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/archive") && init?.method === "POST") {
        if (url.includes(FUND_VEHICLE.id)) {
          return createJsonResponse(
            {
              code: "ZERO_BALANCE_REQUIRED",
              message:
                "Para archivar el vehículo su valor actual debe ser 0,00 € (actual: 46.220,00 €).",
              details: { currentValueCents: 4622000 },
            },
            409,
          );
        }
        zeroArchived = true;
        return createJsonResponse({
          ...ZERO_VALUE_VEHICLE,
          archivedAt: "2026-11-10T10:00:00.000Z",
        } satisfies VehicleDto);
      }
      if (init?.method === "DELETE" && url.includes(ETF_VEHICLE.id)) {
        deletedEtf = true;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/unarchive") && init?.method === "POST") {
        reactivated = true;
        return createJsonResponse({
          ...ARCHIVED_VEHICLE,
          archivedAt: null,
        } satisfies VehicleDto);
      }

      const includeArchived = url.includes("includeArchived=true");
      const activePositions: PortfolioPositionDto[] = [FUND_POSITION];
      if (!deletedEtf) activePositions.push(ETF_POSITION);
      if (!zeroArchived) activePositions.push(ZERO_POSITION);
      const archivedPos: PortfolioPositionDto = reactivated
        ? {
            ...ARCHIVED_POSITION,
            vehicle: { ...ARCHIVED_VEHICLE, archivedAt: null },
          }
        : ARCHIVED_POSITION;

      return createJsonResponse(
        buildOverview(
          includeArchived ? [...activePositions, archivedPos] : activePositions,
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    // Error 409 al archivar con valor > 0
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Fidelity MSCI World Index Fund",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Archivar" }));
    await user.click(
      screen.getByRole("button", { name: "Archivar vehículo" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Para archivar el vehículo su valor actual debe ser 0,00 € (actual: 46.220,00 €).",
    );

    // Archivar a 0,00 €
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Plan Pensiones Liquidado",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Archivar" }));
    await user.click(
      screen.getByRole("button", { name: "Archivar vehículo" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("Plan Pensiones Liquidado"),
      ).not.toBeInTheDocument();
    });

    // Con historial -> Eliminar deshabilitado
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Fidelity MSCI World Index Fund",
      }),
    );
    const disabledDelete = await screen.findByRole("menuitem", {
      name: /Eliminar/i,
    });
    expect(disabledDelete).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");

    // Sin historial -> Eliminar habilitado
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Vanguard S&P 500 UCITS ETF",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
    await user.click(
      screen.getByRole("button", { name: "Eliminar vehículo" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("Vanguard S&P 500 UCITS ETF"),
      ).not.toBeInTheDocument();
    });

    // Reactivar archivado
    await user.click(
      screen.getByRole("switch", { name: "Mostrar archivados" }),
    );
    expect(await screen.findByText("Acción Histórica")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Acciones de Acción Histórica" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Reactivar" }),
    );
    await waitFor(() => {
      expect(screen.queryByText("Archivado")).not.toBeInTheDocument();
    });
  });
});
