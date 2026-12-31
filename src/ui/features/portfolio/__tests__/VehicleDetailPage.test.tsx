import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { Toaster } from "@/ui/components/ui/sonner";
import {
  buildSampleManualXRayResponse,
  buildSampleMarketFundSheetResponse,
  buildSampleSyncMarketFundSheetResponse,
} from "@/ui/features/portfolio/__tests__/fixtures/portfolio-market-sheet.fixtures";
import {
  buildEmptyVehicleXRayResponse as buildEmptyXRayResponse,
  buildVehicleDetail as buildDetail,
  createJsonResponse,
  DETAIL_SAMPLE_VEHICLE as SAMPLE_VEHICLE,
  VALUATION_NOV,
  VEHICLE_ID,
} from "@/ui/features/portfolio/__tests__/fixtures/portfolio-page.fixtures";
import { VehicleDetailPage } from "@/ui/features/portfolio/VehicleDetailPage";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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
    expect(
      screen.getByRole("link", { name: "Cartera" }),
    ).toHaveAttribute(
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

  it("separa las pestañas «Mi posición» y «Ficha del fondo» con MarketFundSheetView, X-Ray editable y sync manual desde Yahoo", async () => {
    const user = userEvent.setup();
    const syncRequests: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return createJsonResponse({ items: [] });
        }
        if (url.includes("/api/market-data/fund-sheet/")) {
          return createJsonResponse(
            buildSampleMarketFundSheetResponse(SAMPLE_VEHICLE.yahooTicker!),
          );
        }
        if (
          init?.method === "POST" &&
          url.includes("/api/market-data/yahoo/fund-sheet/sync")
        ) {
          syncRequests.push(String(init.body ?? ""));
          return createJsonResponse(
            buildSampleSyncMarketFundSheetResponse(SAMPLE_VEHICLE.yahooTicker!),
          );
        }
        if (url.includes("/xray")) {
          return createJsonResponse(
            buildSampleManualXRayResponse(
              VEHICLE_ID,
              SAMPLE_VEHICLE.name,
              SAMPLE_VEHICLE.yahooTicker,
            ),
          );
        }
        if (url.includes("/api/settings/catalog-options")) {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        return createJsonResponse(buildDetail());
      }),
    );

    renderVehicleDetailPage();

    expect(
      await screen.findByText("Historial de valoraciones"),
    ).toBeInTheDocument();
    const positionTab = screen.getByRole("tab", { name: "Mi posición" });
    const fundSheetTab = screen.getByRole("tab", { name: "Ficha del fondo" });
    expect(positionTab).toHaveAttribute("aria-selected", "true");
    expect(fundSheetTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Histórico del vehículo")).toBeInTheDocument();
    expect(
      screen.queryByText("Composición del vehículo (X-Ray)"),
    ).not.toBeInTheDocument();

    await user.click(fundSheetTab);
    expect(fundSheetTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.queryByText("Historial de valoraciones"),
    ).not.toBeInTheDocument();

    expect(
      await screen.findByText("Fidelity MSCI World Index P-ACC-EUR"),
    ).toBeInTheDocument();
    expect(screen.getByText("FIL Investment Management")).toBeInTheDocument();
    expect(
      await screen.findByText("Composición del vehículo (X-Ray)"),
    ).toBeInTheDocument();
    expect(screen.getByText("ASML Holding N.V.")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Actualizar desde Yahoo Finance" }),
    );
    await waitFor(() => {
      expect(syncRequests).toHaveLength(1);
      expect(JSON.parse(syncRequests[0]!)).toEqual({
        yahooTicker: "0P000185P2.F",
        forceRefresh: true,
      });
    });

    await user.click(
      screen.getByRole("button", { name: /Editar composición/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Editar composición (X-Ray)" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await user.click(positionTab);
    expect(await screen.findByText("Noviembre 2026")).toBeInTheDocument();
  });

  it("muestra estado sin ticker en «Ficha del fondo» con acceso directo a VehicleDrawer y dispara sync en segundo plano al añadir ticker", async () => {
    const user = userEvent.setup();
    let currentVehicle: VehicleDto = { ...SAMPLE_VEHICLE, yahooTicker: null };
    const syncBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return createJsonResponse({ items: [] });
        }
        if (url.includes("/xray")) {
          return createJsonResponse({
            ...buildEmptyXRayResponse(),
            yahooTicker: currentVehicle.yahooTicker,
          });
        }
        if (url.includes("/api/settings/catalog-options")) {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        if (init?.method === "PATCH" && url.includes(`/api/vehicles/${VEHICLE_ID}`)) {
          const parsed = JSON.parse(String(init.body ?? "{}")) as {
            name?: string;
            yahooTicker?: string | null;
          };
          currentVehicle = {
            ...currentVehicle,
            name: parsed.name ?? currentVehicle.name,
            yahooTicker: parsed.yahooTicker ?? null,
          };
          return createJsonResponse(currentVehicle);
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
          return createJsonResponse(
            buildSampleSyncMarketFundSheetResponse(String(body.yahooTicker)),
          );
        }
        if (url.includes("/api/market-data/fund-sheet/")) {
          return createJsonResponse(
            buildSampleMarketFundSheetResponse(currentVehicle.yahooTicker!),
          );
        }
        return createJsonResponse(
          buildDetail({
            position: { ...buildDetail().position, vehicle: currentVehicle },
          }),
        );
      }),
    );

    renderVehicleDetailPage();

    const fundSheetTab = await screen.findByRole("tab", {
      name: "Ficha del fondo",
    });
    await user.click(fundSheetTab);

    expect(
      await screen.findByText("Sin ticker de Yahoo Finance vinculado"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Composición del vehículo (X-Ray)"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Añadir ticker Yahoo" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Editar vehículo" }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Ticker Yahoo Finance (opcional)"),
      "VWCE.DE",
    );
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Editar vehículo" }),
      ).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(syncBodies).toEqual([
        { yahooTicker: "VWCE.DE", forceRefresh: false },
      ]);
    });

    // Editar de nuevo sin cambiar yahooTicker no dispara otro sync
    await user.click(screen.getByRole("button", { name: /Editar vehículo/i }));
    const nameInput = await screen.findByLabelText("Nombre del vehículo");
    await user.clear(nameInput);
    await user.type(nameInput, "Vanguard FTSE All-World");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Editar vehículo" }),
      ).not.toBeInTheDocument();
    });
    expect(syncBodies).toHaveLength(1);
  });
});
