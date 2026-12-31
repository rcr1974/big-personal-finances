import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  VEHICLE_DUPLICATE_ACTIVE_CODE,
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { resetMarketFundSheetSyncStateForTests } from "@/ui/api/market-fund-sheet.api";
import { Toaster } from "@/ui/components/ui/sonner";
import {
  buildEmptyVehicleXRayResponse,
  buildPortfolioOverview as buildOverview,
  buildVehicleDetail,
  createJsonResponse,
  DETAIL_SAMPLE_VEHICLE,
  FUND_POSITION,
  FUND_VEHICLE,
  VEHICLE_ID,
} from "@/ui/features/portfolio/__tests__/fixtures/portfolio-page.fixtures";
import { PortfolioPage } from "@/ui/features/portfolio/PortfolioPage";
import { VehicleDetailPage } from "@/ui/features/portfolio/VehicleDetailPage";

afterEach(() => {
  cleanup();
  resetMarketFundSheetSyncStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPortfolioPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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

function renderVehicleDetailPage(vehicleId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/portfolio/${vehicleId}`]}>
        <Routes>
          <Route path="/portfolio/:id" element={<VehicleDetailPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Flujo UI de validación de duplicados en Vehículos", () => {
  it("muestra error bloqueante sin confirmación cuando el ticker Yahoo ya pertenece a un vehículo activo", async () => {
    const user = userEvent.setup();
    const postBodies: Array<Record<string, unknown>> = [];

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
          postBodies.push(
            JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>,
          );
          return createJsonResponse(
            {
              code: VEHICLE_DUPLICATE_ACTIVE_CODE,
              message:
                "Ya existe un vehículo activo con el ticker de Yahoo «0P000171H9.F»: «Azvalor Internacional» (Azvalor). No se puede duplicar.",
            },
            409,
          );
        }
        return createJsonResponse(buildOverview([FUND_POSITION]));
      }),
    );

    renderPortfolioPage();
    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Nuevo vehículo/i }));
    await user.type(
      await screen.findByLabelText("Nombre del vehículo"),
      "Azvalor Internacional",
    );
    await user.type(
      screen.getByLabelText("Ticker Yahoo Finance (opcional)"),
      "0P000171H9.F",
    );
    await user.type(screen.getByLabelText("Entidad"), "MyInvestor");
    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    expect(
      await screen.findByRole("heading", { name: "Nuevo vehículo" }),
    ).toBeInTheDocument();
    expect(
      (
        await screen.findAllByText(
          /Ya existe un vehículo activo con el ticker de Yahoo «0P000171H9\.F»/i,
        )
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole("button", { name: "Crear igualmente" }),
    ).not.toBeInTheDocument();
    expect(postBodies).toHaveLength(1);
  });

  it("pide confirmación cuando coincide con un vehículo archivado, permite cancelar y reenvía con allowArchivedDuplicate al confirmar", async () => {
    const user = userEvent.setup();
    const postBodies: Array<Record<string, unknown>> = [];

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
        if (
          init?.method === "POST" &&
          url.includes("/api/market-data/yahoo/fund-sheet/sync")
        ) {
          return createJsonResponse({}, 200);
        }
        if (init?.method === "POST" && url.endsWith("/api/vehicles")) {
          const body = JSON.parse(String(init.body ?? "{}")) as Record<
            string,
            unknown
          >;
          postBodies.push(body);
          if (body.allowArchivedDuplicate !== true) {
            return createJsonResponse(
              {
                code: VEHICLE_DUPLICATE_ARCHIVED_CODE,
                message:
                  "El ticker de Yahoo «0P000171H9.F» ya pertenece al vehículo archivado «Azvalor Antiguo» (Azvalor). Puedes reactivarlo desde la cartera o continuar para crear uno nuevo.",
              },
              409,
            );
          }
          return createJsonResponse(
            {
              ...FUND_VEHICLE,
              id: "99999999-9999-4999-8999-999999999999",
              name: String(body.name),
              institution: String(body.institution),
              yahooTicker: String(body.yahooTicker),
            } satisfies VehicleDto,
            201,
          );
        }
        return createJsonResponse(buildOverview([FUND_POSITION]));
      }),
    );

    renderPortfolioPage();
    expect(
      await screen.findByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Nuevo vehículo/i }));
    await user.type(
      await screen.findByLabelText("Nombre del vehículo"),
      "Azvalor Nuevo",
    );
    await user.type(
      screen.getByLabelText("Ticker Yahoo Finance (opcional)"),
      "0P000171H9.F",
    );
    await user.type(screen.getByLabelText("Entidad"), "MyInvestor");
    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));

    // Aparece el diálogo de confirmación para archivado
    expect(
      await screen.findByText(/Vehículo archivado con el mismo identificador/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/pertenece al vehículo archivado «Azvalor Antiguo»/i),
    ).toBeInTheDocument();

    // Si cancela, no hace segunda petición y mantiene el drawer abierto
    const cancelButtons = screen.getAllByRole("button", { name: "Cancelar" });
    const dialogCancelButton = cancelButtons.at(-1);
    expect(dialogCancelButton).toBeDefined();
    if (dialogCancelButton !== undefined) {
      await user.click(dialogCancelButton);
    }
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Crear igualmente" }),
      ).not.toBeInTheDocument();
    });
    expect(postBodies).toHaveLength(1);
    expect(
      screen.getByRole("heading", { name: "Nuevo vehículo" }),
    ).toBeInTheDocument();

    // Si vuelve a enviar y confirma, reenvía con allowArchivedDuplicate: true y cierra el drawer
    await user.click(screen.getByRole("button", { name: "Crear vehículo" }));
    await user.click(
      await screen.findByRole("button", { name: "Crear igualmente" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Nuevo vehículo" }),
      ).not.toBeInTheDocument();
    });
    expect(postBodies).toHaveLength(3);
    expect(postBodies[0]?.allowArchivedDuplicate).toBeUndefined();
    expect(postBodies[1]?.allowArchivedDuplicate).toBeUndefined();
    expect(postBodies[2]?.allowArchivedDuplicate).toBe(true);
  });

  it("en detalle de vehículo pide confirmación ante archivado al editar y reenvía PATCH con allowArchivedDuplicate", async () => {
    const user = userEvent.setup();
    const patchBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.includes("/api/settings/catalog-options")) {
          return createJsonResponse({ accountTypes: [], vehicleTypes: [] });
        }
        if (url.includes("/xray")) {
          return createJsonResponse(buildEmptyVehicleXRayResponse());
        }
        if (url.includes("/api/instruments/xray-known-holdings")) {
          return createJsonResponse({ items: [] });
        }
        if (
          init?.method === "POST" &&
          url.includes("/api/market-data/yahoo/fund-sheet/sync")
        ) {
          return createJsonResponse({}, 200);
        }
        if (
          init?.method === "PATCH" &&
          url.includes(`/api/vehicles/${VEHICLE_ID}`)
        ) {
          const body = JSON.parse(String(init.body ?? "{}")) as Record<
            string,
            unknown
          >;
          patchBodies.push(body);
          if (body.allowArchivedDuplicate !== true) {
            return createJsonResponse(
              {
                code: VEHICLE_DUPLICATE_ARCHIVED_CODE,
                message:
                  "El ticker de Yahoo «0P000171H9.F» ya pertenece al vehículo archivado «Azvalor Antiguo» (Azvalor). Puedes reactivarlo desde la cartera o continuar para guardar el cambio.",
              },
              409,
            );
          }
          return createJsonResponse({
            ...DETAIL_SAMPLE_VEHICLE,
            yahooTicker: String(body.yahooTicker),
          } satisfies VehicleDto);
        }
        return createJsonResponse(buildVehicleDetail());
      }),
    );

    renderVehicleDetailPage(VEHICLE_ID);
    expect(
      await screen.findByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Editar vehículo/i }));
    const tickerInput = await screen.findByLabelText(
      "Ticker Yahoo Finance (opcional)",
    );
    await user.clear(tickerInput);
    await user.type(tickerInput, "0P000171H9.F");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText(/Vehículo archivado con el mismo identificador/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Guardar igualmente" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Editar vehículo" }),
      ).not.toBeInTheDocument();
    });
    expect(patchBodies).toHaveLength(2);
    expect(patchBodies[1]?.allowArchivedDuplicate).toBe(true);
  });
});
