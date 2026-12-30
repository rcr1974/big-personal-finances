import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  CatalogOptionDto,
  ListCatalogOptionsResponseDto,
} from "@/shared/contracts/catalog-options.contract";
import { CatalogOptionsCard } from "@/ui/features/settings/CatalogOptionsCard";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_CATALOG: ListCatalogOptionsResponseDto = {
  accountTypes: [
    {
      id: "11111111-1111-4111-8111-111111111101",
      catalogType: "account_type",
      key: "checking",
      label: "Corriente",
      shortLabel: "Corriente",
      sortOrder: 0,
      isSystem: true,
      isActive: true,
      usageCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      catalogType: "account_type",
      key: "savings",
      label: "Remunerada",
      shortLabel: "Remunerada",
      sortOrder: 1,
      isSystem: true,
      isActive: false,
      usageCount: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  vehicleTypes: [
    {
      id: "22222222-2222-4222-8222-222222222201",
      catalogType: "vehicle_type",
      key: "fund_portfolio",
      label: "Cartera de fondos",
      shortLabel: "Cartera",
      sortOrder: 0,
      isSystem: true,
      isActive: true,
      usageCount: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      catalogType: "vehicle_type",
      key: "crypto_etp",
      label: "ETP Cripto",
      shortLabel: "Cripto",
      sortOrder: 1,
      isSystem: false,
      isActive: true,
      usageCount: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      catalogType: "vehicle_type",
      key: "gold_etc",
      label: "ETC Oro",
      shortLabel: "Oro",
      sortOrder: 2,
      isSystem: false,
      isActive: true,
      usageCount: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderCatalogOptionsCard() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <CatalogOptionsCard />
    </QueryClientProvider>,
  );

  return { queryClient, ...view };
}

describe("CatalogOptionsCard", () => {
  it("muestra estado Loading y gestiona estado Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const pending: { resolve: ((response: Response) => void) | null } = {
      resolve: null,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            pending.resolve = resolve;
          }),
      )
      .mockResolvedValueOnce(createJsonResponse(SAMPLE_CATALOG));

    vi.stubGlobal("fetch", fetchMock);

    renderCatalogOptionsCard();

    expect(
      screen.getByRole("status", { name: /Cargando catálogos de tipos/i }),
    ).toBeInTheDocument();

    pending.resolve?.(
      createJsonResponse(
        {
          code: "INTERNAL_ERROR",
          message: "Error temporal al cargar catálogos",
        },
        500,
      ),
    );

    expect(
      await screen.findByText("Error temporal al cargar catálogos"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(await screen.findByText("Corriente")).toBeInTheDocument();
  });

  it("cambia entre pestañas, muestra nota informativa en Tipos de vehículo y protege el último tipo activo", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_CATALOG),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderCatalogOptionsCard();

    expect(await screen.findByText("Corriente")).toBeInTheDocument();
    expect(screen.getByText("2 usos")).toBeInTheDocument();
    expect(screen.getByText("Oculto")).toBeInTheDocument();

    // En accountTypes solo queda 1 activo ("Corriente"), así que Ocultar debe estar deshabilitado
    const hideCheckingBtn = screen.getByRole("button", {
      name: /Ocultar Corriente/i,
    });
    expect(hideCheckingBtn).toBeDisabled();

    // Cambiar a pestaña Tipos de vehículo
    await user.click(screen.getByRole("tab", { name: /Tipos de vehículo/i }));

    expect(await screen.findByText("Cartera de fondos")).toBeInTheDocument();
    expect(
      screen.getByText(/Cartera, Análisis histórico y Watchlist/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Índice de referencia/i)).toBeInTheDocument();

    // Reglas de borrado: sistema (disabled), personalizado en uso (disabled), personalizado sin uso (enabled)
    expect(
      screen.getByRole("button", { name: /Eliminar Cartera de fondos/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Eliminar ETC Oro/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Eliminar ETP Cripto/i }),
    ).toBeEnabled();
  });

  it("valida formulario con Zod, crea un tipo nuevo y muestra error 409 en el diálogo si está duplicado", async () => {
    const user = userEvent.setup();
    let createCalls = 0;

    const createdOption: CatalogOptionDto = {
      id: "22222222-2222-4222-8222-222222222299",
      catalogType: "vehicle_type",
      key: "roboadvisor",
      label: "Roboadvisor",
      shortLabel: "Robo",
      sortOrder: 3,
      isSystem: false,
      isActive: true,
      usageCount: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options" && init?.method === "POST") {
        createCalls += 1;
        if (createCalls === 1) {
          return createJsonResponse(
            {
              code: "DUPLICATE_ENTRY",
              message: "Ya existe un tipo con ese nombre en este catálogo.",
            },
            409,
          );
        }
        return createJsonResponse(createdOption, 201);
      }
      return createJsonResponse(SAMPLE_CATALOG);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCatalogOptionsCard();

    await screen.findByText("Corriente");
    await user.click(screen.getByRole("tab", { name: /Tipos de vehículo/i }));
    await user.click(screen.getByRole("button", { name: /Nuevo tipo/i }));

    const dialog = await screen.findByRole("dialog");

    // Validación Zod: nombre obligatorio
    await user.click(
      within(dialog).getByRole("button", { name: /Crear tipo/i }),
    );
    expect(
      await within(dialog).findByText(/El nombre es obligatorio/i),
    ).toBeInTheDocument();
    expect(createCalls).toBe(0);

    // Intento con duplicado (409)
    const labelInput = within(dialog).getByLabelText(/Nombre del tipo/i);
    const shortInput = within(dialog).getByLabelText(/Etiqueta corta/i);
    await user.type(labelInput, "Cartera de fondos");
    await user.click(
      within(dialog).getByRole("button", { name: /Crear tipo/i }),
    );

    expect(
      await within(dialog).findByText(
        "Ya existe un tipo con ese nombre en este catálogo.",
      ),
    ).toBeInTheDocument();

    // Creación exitosa
    await user.clear(labelInput);
    await user.type(labelInput, "Roboadvisor");
    await user.type(shortInput, "Robo");
    await user.click(
      within(dialog).getByRole("button", { name: /Crear tipo/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/settings/catalog-options",
        expect.anything(),
      );
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings/catalog-options",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          catalogType: "vehicle_type",
          label: "Roboadvisor",
          shortLabel: "Robo",
        }),
      }),
    );
  });

  it("permite editar, reordenar, ocultar/mostrar y eliminar un tipo personalizado sin uso tras ConfirmDialog", async () => {
    const user = userEvent.setup();
    const patchCalls: { url: string; body: unknown }[] = [];
    const deleteCalls: string[] = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (init?.method === "PATCH") {
        patchCalls.push({
          url,
          body: JSON.parse(String(init.body)),
        });
        return createJsonResponse(SAMPLE_CATALOG.vehicleTypes[1]);
      }
      if (init?.method === "DELETE") {
        deleteCalls.push(url);
        return createJsonResponse({ deleted: true });
      }
      return createJsonResponse(SAMPLE_CATALOG);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCatalogOptionsCard();
    await screen.findByText("Corriente");
    await user.click(screen.getByRole("tab", { name: /Tipos de vehículo/i }));
    await screen.findByText("ETP Cripto");

    // 1. Editar ETP Cripto
    await user.click(screen.getByRole("button", { name: /Editar ETP Cripto/i }));
    const editDialog = await screen.findByRole("dialog");
    const labelInput = within(editDialog).getByLabelText(/Nombre del tipo/i);
    await user.clear(labelInput);
    await user.type(labelInput, "ETP Activos Digitales");
    await user.click(
      within(editDialog).getByRole("button", { name: /Guardar cambios/i }),
    );

    await waitFor(() => {
      expect(patchCalls).toContainEqual({
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
        body: {
          label: "ETP Activos Digitales",
          shortLabel: "Cripto",
        },
      });
    });

    // 2. Subir ETP Cripto (intercambia orden con Cartera de fondos)
    await user.click(screen.getByRole("button", { name: /Subir ETP Cripto/i }));
    await waitFor(() => {
      expect(patchCalls).toContainEqual({
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
        body: { sortOrder: 0 },
      });
      expect(patchCalls).toContainEqual({
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222201",
        body: { sortOrder: 1 },
      });
    });

    // 3. Ocultar ETP Cripto
    await user.click(
      screen.getByRole("button", { name: /Ocultar ETP Cripto/i }),
    );
    await waitFor(() => {
      expect(patchCalls).toContainEqual({
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
        body: { isActive: false },
      });
    });

    // 4. Eliminar ETP Cripto con ConfirmDialog
    await user.click(
      screen.getByRole("button", { name: /Eliminar ETP Cripto/i }),
    );
    const confirmDialog = await screen.findByRole("dialog");
    await user.click(
      within(confirmDialog).getByRole("button", { name: /Sí, eliminar/i }),
    );

    await waitFor(() => {
      expect(deleteCalls).toContain(
        "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
      );
    });
  });

  it("muestra estado Empty si el catálogo llega vacío y deshabilita Nuevo tipo al alcanzar el límite de 30", async () => {
    const emptyCatalog: ListCatalogOptionsResponseDto = {
      accountTypes: [],
      vehicleTypes: Array.from({ length: 30 }, (_, index) => ({
        id: `33333333-3333-4333-8333-${String(index).padStart(12, "0")}`,
        catalogType: "vehicle_type" as const,
        key: `tipo_${index}`,
        label: `Tipo ${index}`,
        shortLabel: `T${index}`,
        sortOrder: index,
        isSystem: false,
        isActive: true,
        usageCount: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      })),
    };

    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => createJsonResponse(emptyCatalog)),
    );

    renderCatalogOptionsCard();

    expect(
      await screen.findByText(/No hay tipos configurados/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Tipos de vehículo/i }));

    expect(
      screen.getByRole("button", { name: /Nuevo tipo/i }),
    ).toBeDisabled();
    expect(screen.getByText("30 / 30")).toBeInTheDocument();
  });

  it("revierte el sortOrder del primer elemento si falla el segundo PATCH al reordenar", async () => {
    const user = userEvent.setup();
    const patchCalls: { url: string; body: unknown }[] = [];
    let patchIndex = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (init?.method === "PATCH") {
        patchIndex += 1;
        patchCalls.push({
          url,
          body: JSON.parse(String(init.body)),
        });
        if (patchIndex === 2) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Fallo al actualizar el orden del elemento vecino",
            },
            500,
          );
        }
        return createJsonResponse(SAMPLE_CATALOG.vehicleTypes[1]);
      }
      return createJsonResponse(SAMPLE_CATALOG);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCatalogOptionsCard();
    await screen.findByText("Corriente");
    await user.click(screen.getByRole("tab", { name: /Tipos de vehículo/i }));
    await screen.findByText("ETP Cripto");

    await user.click(screen.getByRole("button", { name: /Subir ETP Cripto/i }));

    expect(
      await screen.findByText(
        "Fallo al actualizar el orden del elemento vecino",
      ),
    ).toBeInTheDocument();
    expect(patchCalls).toEqual([
      {
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
        body: { sortOrder: 0 },
      },
      {
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222201",
        body: { sortOrder: 1 },
      },
      {
        url: "/api/settings/catalog-options/22222222-2222-4222-8222-222222222202",
        body: { sortOrder: 1 },
      },
    ]);
  });
});
