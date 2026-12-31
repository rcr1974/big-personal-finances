import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PortfolioPositionDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { Toaster } from "@/ui/components/ui/sonner";
import { buildSampleSyncMarketFundSheetResponse } from "@/ui/features/portfolio/__tests__/fixtures/portfolio-market-sheet.fixtures";
import {
  ARCHIVED_POSITION,
  ARCHIVED_VEHICLE,
  buildPortfolioOverview as buildOverview,
  createJsonResponse,
  ETF_POSITION,
  ETF_VEHICLE,
  FUND_POSITION,
  FUND_VEHICLE,
  ZERO_POSITION,
  ZERO_VALUE_VEHICLE,
} from "@/ui/features/portfolio/__tests__/fixtures/portfolio-page.fixtures";
import { PortfolioPage } from "@/ui/features/portfolio/PortfolioPage";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

  it("cierra el drawer al instante y dispara sync en segundo plano al crear o editar un vehículo con yahooTicker", async () => {
    const user = userEvent.setup();
    const syncBodies: Array<Record<string, unknown>> = [];
    const deferredSync: { resolve: ((res: Response) => void) | null } = {
      resolve: null,
    };
    const createdId = "55555555-5555-4555-8555-555555555555";

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.includes("/api/settings/catalog-options")) {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return createJsonResponse({ items: [] });
        }
        if (init?.method === "POST" && url.endsWith("/api/vehicles")) {
          const body = JSON.parse(String(init.body ?? "{}")) as {
            name: string;
            institution: string;
            yahooTicker?: string | null;
          };
          return createJsonResponse(
            {
              ...ETF_VEHICLE,
              id: createdId,
              name: body.name,
              institution: body.institution,
              yahooTicker: body.yahooTicker ?? null,
            } satisfies VehicleDto,
            201,
          );
        }
        if (init?.method === "PATCH" && url.includes(`/api/vehicles/${FUND_VEHICLE.id}`)) {
          const body = JSON.parse(String(init.body ?? "{}")) as {
            yahooTicker?: string | null;
          };
          return createJsonResponse({
            ...FUND_VEHICLE,
            yahooTicker: body.yahooTicker ?? null,
          } satisfies VehicleDto);
        }
        if (
          init?.method === "POST" &&
          url.includes("/api/market-data/yahoo/fund-sheet/sync")
        ) {
          const body = JSON.parse(String(init.body ?? "{}")) as Record<
            string,
            unknown
          >;
          syncBodies.push(body);
          if (syncBodies.length === 1) {
            return new Promise<Response>((resolve) => {
              deferredSync.resolve = resolve;
            });
          }
          return createJsonResponse(
            buildSampleSyncMarketFundSheetResponse(String(body.yahooTicker)),
          );
        }
        return createJsonResponse(buildOverview([FUND_POSITION]));
      }),
    );

    renderPortfolioPage();
    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    // 1. Alta con yahooTicker: drawer se cierra antes de resolver sync
    await user.click(screen.getByRole("button", { name: /Nuevo vehículo/i }));
    await user.type(
      await screen.findByLabelText("Nombre del vehículo"),
      "Vanguard FTSE All-World",
    );
    await user.type(screen.getByLabelText("Entidad"), "Interactive Brokers");
    await user.type(
      screen.getByLabelText("Ticker Yahoo Finance (opcional)"),
      "VWCE.DE",
    );
    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Nuevo vehículo" }),
      ).not.toBeInTheDocument();
    });
    expect(syncBodies).toEqual([
      { yahooTicker: "VWCE.DE", forceRefresh: false },
    ]);

    deferredSync.resolve?.(
      createJsonResponse(buildSampleSyncMarketFundSheetResponse("VWCE.DE")),
    );
    expect(
      await screen.findByText(/Ficha de VWCE\.DE sincronizada/i),
    ).toBeInTheDocument();

    // 2. Edición añadiendo yahooTicker dispara sync en segundo plano
    await user.click(
      screen.getByRole("button", {
        name: "Acciones de Fidelity MSCI World Index Fund",
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Editar" }));
    await user.type(
      await screen.findByLabelText("Ticker Yahoo Finance (opcional)"),
      "IWDA.AS",
    );
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
        { yahooTicker: "IWDA.AS", forceRefresh: false },
      ]);
    });

    // 3. Alta sin yahooTicker NO dispara sync en segundo plano
    await user.click(screen.getByRole("button", { name: /Nuevo vehículo/i }));
    await user.type(
      await screen.findByLabelText("Nombre del vehículo"),
      "Plan Pensiones Local",
    );
    await user.type(screen.getByLabelText("Entidad"), "Indexa Capital");
    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Nuevo vehículo" }),
      ).not.toBeInTheDocument();
    });
    expect(syncBodies).toHaveLength(2);
  });
});
