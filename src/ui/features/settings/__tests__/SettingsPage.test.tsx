import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AppSettingsDto } from "@/shared/contracts/settings.contract";
import { SettingsPage } from "@/ui/features/settings/SettingsPage";
import {
  DEFAULT_CATALOG_OPTIONS,
  DEFAULT_SETTINGS,
  DEMO_RESPONSE,
  RESET_RESPONSE,
  createJsonResponse,
} from "./fixtures/settings-page.fixtures";
import userEvent from "@testing-library/user-event";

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

function renderSettingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { queryClient, ...view };
}

describe("SettingsPage (estados, PreferencesCard y DangerZoneCard)", () => {
  it("muestra estado Loading y gestiona estado Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    const pending: { resolve: ((response: Response) => void) | null } = {
      resolve: null,
    };

    let settingsCalls = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      settingsCalls += 1;
      if (settingsCalls === 1) {
        return new Promise<Response>((resolve) => {
          pending.resolve = resolve;
        });
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });

    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();

    expect(
      screen.getByRole("status", { name: /Cargando ajustes/i }),
    ).toBeInTheDocument();

    pending.resolve?.(
      createJsonResponse(
        {
          code: "INTERNAL_ERROR",
          message: "No se pudieron cargar las preferencias locales",
        },
        500,
      ),
    );

    await waitFor(() => {
      expect(
        screen.getByText("No se pudieron cargar las preferencias locales"),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Preferencias y Detector de Erratas/i),
      ).toBeInTheDocument();
    });
  });

  it("PreferencesCard valida umbral Zod (5..100), deshabilita umbral si alertas están apagadas y guarda con PATCH /api/settings", async () => {
    const user = userEvent.setup();
    const updatedSettings: AppSettingsDto = {
      ...DEFAULT_SETTINGS,
      anomalyThresholdPct: 40,
      anomalyAlertsEnabled: false,
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/settings" && init?.method === "PATCH") {
        return createJsonResponse(updatedSettings);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();

    const thresholdInput = await screen.findByLabelText(/Umbral de variación/i);
    expect(thresholdInput).toHaveValue(25);
    const currencyInput = screen.getByLabelText(/Moneda base/i);
    expect(currencyInput).toHaveAttribute("readonly");
    expect(currencyInput).toHaveValue("EUR (€) — Euro");

    // Validación cliente Zod: valor fuera de rango (4 y 101)
    await user.clear(thresholdInput);
    await user.type(thresholdInput, "4");
    await user.click(
      screen.getByRole("button", { name: /Guardar preferencias/i }),
    );

    expect(await screen.findByText(/Mínimo 5%/i)).toBeInTheDocument();
    expect(thresholdInput).toHaveAttribute("aria-invalid", "true");

    await user.clear(thresholdInput);
    await user.type(thresholdInput, "101");
    await user.click(
      screen.getByRole("button", { name: /Guardar preferencias/i }),
    );
    expect(await screen.findByText(/Máximo 100%/i)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some((call) => call[1]?.method === "PATCH"),
    ).toBe(false);

    // Valor válido + apagar switch
    await user.clear(thresholdInput);
    await user.type(thresholdInput, "40");

    const alertsSwitch = screen.getByRole("switch", {
      name: /Activar alertas de variación brusca/i,
    });
    await user.click(alertsSwitch);
    expect(thresholdInput).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: /Guardar preferencias/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            anomalyThresholdPct: 40,
            anomalyAlertsEnabled: false,
          }),
        }),
      );
    });
  });

  it("DangerZoneCard carga datos demo tras ConfirmDialog y exige escribir BORRAR para resetear, invalidando caché global", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/settings/demo-data") {
        return createJsonResponse(DEMO_RESPONSE);
      }
      if (url === "/api/settings/reset") {
        return createJsonResponse(RESET_RESPONSE);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient } = renderSettingsPage();
    queryClient.setQueryData(["dashboard"], { cached: true });
    queryClient.setQueryData(["accounts"], { cached: true });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    // 1. Cargar datos demo
    const demoButton = await screen.findByRole("button", {
      name: /Cargar datos de demostración/i,
    });
    await user.click(demoButton);

    const demoDialog = await screen.findByRole("dialog");
    await user.click(
      within(demoDialog).getByRole("button", {
        name: /Cargar datos demo/i,
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings/demo-data",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ confirmOverwrite: true }),
        }),
      );
    });
    expect(invalidateSpy).toHaveBeenCalledWith();

    invalidateSpy.mockClear();

    // 2. Borrar todos los datos exigiendo "BORRAR"
    const resetButton = screen.getByRole("button", {
      name: /Borrar todos los datos/i,
    });
    await user.click(resetButton);

    const resetDialog = await screen.findByRole("dialog");
    const confirmResetButton = within(resetDialog).getByRole("button", {
      name: /Borrar todo/i,
    });
    const keywordInput = within(resetDialog).getByLabelText(
      /Escribe BORRAR para confirmar/i,
    );

    expect(confirmResetButton).toBeDisabled();

    await user.type(keywordInput, "borrar");
    expect(confirmResetButton).toBeDisabled();

    await user.clear(keywordInput);
    await user.type(keywordInput, "BORRAR");
    expect(confirmResetButton).toBeEnabled();

    await user.click(confirmResetButton);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings/reset",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ confirmation: "BORRAR" }),
        }),
      );
    });
    expect(invalidateSpy).toHaveBeenCalledWith();
    expect(queryClient.getQueryState(["accounts"])?.isInvalidated).toBe(true);
  });

  it("PreferencesCard restaura el último umbral válido al apagar alertas si el campo contenía un valor inválido y permite guardar", async () => {
    const user = userEvent.setup();
    const updatedSettings: AppSettingsDto = {
      ...DEFAULT_SETTINGS,
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: false,
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/settings" && init?.method === "PATCH") {
        return createJsonResponse(updatedSettings);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();

    const thresholdInput = await screen.findByLabelText(/Umbral de variación/i);
    await user.clear(thresholdInput);
    await user.type(thresholdInput, "4");
    await user.click(
      screen.getByRole("button", { name: /Guardar preferencias/i }),
    );
    expect(await screen.findByText(/Mínimo 5%/i)).toBeInTheDocument();

    const alertsSwitch = screen.getByRole("switch", {
      name: /Activar alertas de variación brusca/i,
    });
    await user.click(alertsSwitch);

    expect(thresholdInput).toBeDisabled();
    expect(thresholdInput).toHaveValue(25);
    expect(screen.queryByText(/Mínimo 5%/i)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Guardar preferencias/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            anomalyThresholdPct: 25,
            anomalyAlertsEnabled: false,
          }),
        }),
      );
    });
  });

  it("DangerZoneCard muestra el error del servidor en InlineBanner si falla el reset", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/settings/reset") {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "No se pudo completar el borrado local",
          },
          500,
        );
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();

    const resetButton = await screen.findByRole("button", {
      name: /Borrar todos los datos/i,
    });
    await user.click(resetButton);

    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(/Escribe BORRAR para confirmar/i),
      "BORRAR",
    );
    await user.click(
      within(dialog).getByRole("button", { name: /Borrar todo/i }),
    );

    expect(
      await screen.findByText("No se pudo completar el borrado local"),
    ).toBeInTheDocument();
  });
});
