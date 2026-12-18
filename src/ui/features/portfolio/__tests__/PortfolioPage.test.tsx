import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  ListVehiclesResponseDto,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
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
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3850000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
};

const ETF_VEHICLE: VehicleDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 2640000,
  currentValueCents: 3210000,
  startMonth: "2025-06",
  infoUnits: "312.5",
  infoUnitPriceCents: 10272,
  infoUpdatedAt: "2026-03-01T10:00:00.000Z",
  hasHistory: false,
  archivedAt: null,
  createdAt: "2025-06-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
};

const ZERO_VALUE_VEHICLE: VehicleDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Plan Pensiones Liquidado",
  isinOrTicker: "DGSFP N5138",
  type: "pension_plan",
  institution: "Indexa Capital",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2024-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const ARCHIVED_VEHICLE: VehicleDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Acción Histórica",
  isinOrTicker: "NL0010273215",
  type: "stock",
  institution: "Interactive Brokers",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-03",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  hasHistory: true,
  archivedAt: "2026-02-15T12:00:00.000Z",
  createdAt: "2024-03-01T10:00:00.000Z",
  updatedAt: "2026-02-15T12:00:00.000Z",
};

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
      <PortfolioPage />
      <Toaster />
    </QueryClientProvider>,
  );
}

describe("PortfolioPage", () => {
  it("muestra estado Loading (TableSkeleton) mientras carga la cartera", () => {
    const pendingFetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", pendingFetch);

    renderPortfolioPage();

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty sin vehículos con CTA '+ Añadir primer vehículo' que abre el drawer", async () => {
    const user = userEvent.setup();
    const emptyResponse: ListVehiclesResponseDto = {
      vehicles: [],
      totalActiveValueCents: 0,
      availableInstitutions: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(emptyResponse)),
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
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Error al consultar la cartera local",
          },
          500,
        ),
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          vehicles: [FUND_VEHICLE],
          totalActiveValueCents: 4622000,
          availableInstitutions: ["MyInvestor"],
        } satisfies ListVehiclesResponseDto),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Error al consultar la cartera local"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renderiza columnas DTO, filtra por búsqueda/tipo/archivados y muestra variante Empty con 'Limpiar filtros'", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(
        typeof input === "string" ? input : input.toString(),
        "http://localhost",
      );
      const search = url.searchParams.get("search")?.toLowerCase() ?? "";
      const type = url.searchParams.get("type");
      const includeArchived = url.searchParams.get("includeArchived") === "true";

      const allVehicles = includeArchived
        ? [FUND_VEHICLE, ETF_VEHICLE, ARCHIVED_VEHICLE]
        : [FUND_VEHICLE, ETF_VEHICLE];

      const filtered = allVehicles.filter((vehicle) => {
        if (type !== null && vehicle.type !== type) {
          return false;
        }
        if (search.length > 0) {
          const matchesName = vehicle.name.toLowerCase().includes(search);
          const matchesIsin =
            vehicle.isinOrTicker?.toLowerCase().includes(search) ?? false;
          if (!matchesName && !matchesIsin) {
            return false;
          }
        }
        return true;
      });

      return createJsonResponse({
        vehicles: filtered,
        totalActiveValueCents: 7832000,
        availableInstitutions: ["Interactive Brokers", "MyInvestor"],
      } satisfies ListVehiclesResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();
    expect(screen.getByText("IE00BYX5NX33")).toBeInTheDocument();
    expect(screen.getByText("Fondo de inversión")).toBeInTheDocument();
    expect(screen.getByText("MyInvestor")).toBeInTheDocument();
    expect(screen.getByText("312.5 uds · 102,72 €")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    const fundValue = screen.getByText("46.220,00 €");
    expect(fundValue).toHaveClass("tabular-nums", "font-semibold");
    expect(screen.getAllByText("78.320,00 €").length).toBeGreaterThanOrEqual(1);

    // Filtrar por pill de tipo ETFs
    await user.click(screen.getByRole("button", { name: "ETFs" }));
    await waitFor(() => {
      expect(
        screen.queryByText("Fidelity MSCI World Index Fund"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText("Vanguard S&P 500 UCITS ETF")).toBeInTheDocument();

    // Búsqueda sin coincidencias -> Empty de filtros + botón Limpiar filtros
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
    expect(searchInput).toHaveValue("");

    // Activar switch Mostrar archivados
    await user.click(
      screen.getByRole("switch", { name: "Mostrar archivados" }),
    );
    expect(await screen.findByText("Acción Histórica")).toBeInTheDocument();
    expect(screen.getByText("Archivado")).toBeInTheDocument();
  });

  it("muestra error exacto 409 ZERO_BALANCE_REQUIRED al archivar con valor > 0 y permite archivar a 0,00 €", async () => {
    const user = userEvent.setup();
    let zeroArchived = false;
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
          archivedAt: "2026-03-10T10:00:00.000Z",
        } satisfies VehicleDto);
      }

      return createJsonResponse({
        vehicles: zeroArchived
          ? [FUND_VEHICLE]
          : [FUND_VEHICLE, ZERO_VALUE_VEHICLE],
        totalActiveValueCents: 4622000,
        availableInstitutions: ["Indexa Capital", "MyInvestor"],
      } satisfies ListVehiclesResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    // Intentar archivar vehículo con valor > 0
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

    // Archivar vehículo con valor 0,00 €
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
  });

  it("deshabilita Eliminar cuando hasHistory=true, permite borrar sin historial y reactivar archivados", async () => {
    const user = userEvent.setup();
    let deletedEtf = false;
    let reactivated = false;

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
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
      const baseList = deletedEtf
        ? [FUND_VEHICLE]
        : [FUND_VEHICLE, ETF_VEHICLE];
      const archivedItem = reactivated
        ? { ...ARCHIVED_VEHICLE, archivedAt: null }
        : ARCHIVED_VEHICLE;

      return createJsonResponse({
        vehicles: includeArchived ? [...baseList, archivedItem] : baseList,
        totalActiveValueCents: deletedEtf ? 4622000 : 7832000,
        availableInstitutions: ["Interactive Brokers", "MyInvestor"],
      } satisfies ListVehiclesResponseDto);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPortfolioPage();

    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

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

    // Sin historial -> Eliminar habilitado + confirmación destructiva
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Vanguard S&P 500 UCITS ETF",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
    expect(
      await screen.findByText("¿Eliminar «Vanguard S&P 500 UCITS ETF»?"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Eliminar vehículo" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText("Vanguard S&P 500 UCITS ETF"),
      ).not.toBeInTheDocument();
    });

    // Reactivar vehículo archivado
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
