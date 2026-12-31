import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "@/ui/features/settings/SettingsPage";
import {
  DEFAULT_CATALOG_OPTIONS,
  DEFAULT_SETTINGS,
  SAMPLE_BACKUP,
  VALID_PREVIEW,
  VALID_V1_PREVIEW,
  VALID_V2_PREVIEW,
  VALID_V3_PREVIEW,
  INVALID_PREVIEW,
  IMPORT_RESPONSE,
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

describe("SettingsPage (BackupCard: export, preview, import y retrocompatibilidad)", () => {
  it("BackupCard muestra estado Empty y exporta copia JSON descargando un Blob", async () => {
    const user = userEvent.setup();
    const createObjectUrlMock = vi.fn(() => "blob:http://localhost/export-1");
    const revokeObjectUrlMock = vi.fn();

    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    let currentSettings = DEFAULT_SETTINGS;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/export") {
        currentSettings = {
          ...DEFAULT_SETTINGS,
          lastBackupAt: SAMPLE_BACKUP.exportedAt,
        };
        return createJsonResponse(SAMPLE_BACKUP);
      }
      return createJsonResponse(currentSettings);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();

    expect(
      await screen.findByText(/Aún no has realizado ninguna copia/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ningún archivo seleccionado/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Exportar copia JSON/i }),
    );

    await waitFor(() => {
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith(
      "blob:http://localhost/export-1",
    );
  });

  it("BackupCard detecta JSON corrupto localmente sin llamar al servidor y muestra errores de preview inválido manteniendo Restaurar copia deshabilitado", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(INVALID_PREVIEW);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);

    // 1. Archivo JSON sintácticamente corrupto
    const corruptFile = new File(["{ broken json"], "corrupto.json", {
      type: "application/json",
    });
    fireEvent.change(fileInput, { target: { files: [corruptFile] } });

    expect(
      await screen.findByText(/no contiene un JSON válido/i),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]) === "/api/backup/preview"),
    ).toBe(false);

    // 2. Archivo JSON sintácticamente válido pero rechazado en /api/backup/preview
    const invalidSchemaFile = new File(
      [JSON.stringify({ schemaVersion: 1, data: {} })],
      "fk-rota.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [invalidSchemaFile] } });

    expect(
      await screen.findByText(
        "monthlyFlows[0]: accountId no existe en data.accounts",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "valuations[1]: vehicleId no existe en data.vehicles",
      ),
    ).toBeInTheDocument();

    const restoreButton = screen.getByRole("button", {
      name: /Restaurar copia/i,
    });
    expect(restoreButton).toBeDisabled();
  });

  it("BackupCard muestra previsualización comparativa válida, confirma en ConfirmDialog, importa e invalida globalmente la caché", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(VALID_PREVIEW);
      }
      if (url === "/api/backup/import") {
        return createJsonResponse(IMPORT_RESPONSE);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient } = renderSettingsPage();
    queryClient.setQueryData(["dashboard"], { netWorthCents: 100 });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const validFile = new File(
      [JSON.stringify(SAMPLE_BACKUP)],
      "finanzas-backup-2026-12-19.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const table = await screen.findByRole("table", {
      name: /Comparativa de datos del backup/i,
    });
    expect(within(table).getByText("Cuentas")).toBeInTheDocument();
    expect(within(table).getByText("Flujos mensuales")).toBeInTheDocument();
    expect(within(table).getByText("Objetivos de cubos")).toBeInTheDocument();
    expect(within(table).getByText("Instrumentos de análisis")).toBeInTheDocument();
    expect(within(table).getByText("Rentabilidades anuales")).toBeInTheDocument();
    expect(within(table).getByText("Registros mensuales")).toBeInTheDocument();
    expect(within(table).getByText("Watchlist · Instrumentos")).toBeInTheDocument();
    expect(within(table).getByText("Watchlist · Enlaces")).toBeInTheDocument();
    expect(within(table).getByText("Watchlist · Etiquetas")).toBeInTheDocument();
    expect(within(table).getByText("Watchlist · Retornos anuales")).toBeInTheDocument();
    expect(within(table).getByText("Watchlist · Series mensuales")).toBeInTheDocument();
    expect(within(table).getByText("18")).toBeInTheDocument();
    expect(within(table).getByText("24")).toBeInTheDocument();
    expect(within(table).getByText("41")).toBeInTheDocument();
    expect(within(table).getByText("33")).toBeInTheDocument();
    expect(within(table).getByText("49")).toBeInTheDocument();
    expect(within(table).getByText("34")).toBeInTheDocument();

    const restoreButton = screen.getByRole("button", {
      name: /Restaurar copia/i,
    });
    expect(restoreButton).toBeEnabled();
    await user.click(restoreButton);

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Restaurar copia de seguridad/i),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: /Sí, restaurar copia/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/backup/import",
        expect.objectContaining({ method: "POST" }),
      );
    });

    expect(invalidateSpy).toHaveBeenCalledWith();
    expect(queryClient.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
  });

  it("BackupCard muestra error del servidor si POST /api/backup/import rechaza el backup", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(VALID_PREVIEW);
      }
      if (url === "/api/backup/import") {
        return createJsonResponse(
          {
            code: "VALIDATION_ERROR",
            message: "Backup rechazado por el servidor",
            details: { errors: ["Integridad referencial rota"] },
          },
          400,
        );
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const validFile = new File([JSON.stringify(SAMPLE_BACKUP)], "backup.json", {
      type: "application/json",
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const restoreButton = await screen.findByRole("button", {
      name: /Restaurar copia/i,
    });
    await user.click(restoreButton);

    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: /Sí, restaurar copia/i }),
    );

    expect(
      await screen.findByText("Backup rechazado por el servidor"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Integridad referencial rota"),
    ).toBeInTheDocument();
  });

  it("BackupCard rechaza en cliente archivos > 10 MB sin llamar a la API, y muestra banners de error con Reintentar en preview y error en export", async () => {
    const user = userEvent.setup();
    let previewAttempts = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/export") {
        return createJsonResponse(
          {
            code: "INTERNAL_ERROR",
            message: "Error temporal al generar el archivo JSON",
          },
          500,
        );
      }
      if (url === "/api/backup/preview") {
        previewAttempts += 1;
        if (previewAttempts === 1) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Fallo temporal al analizar la copia",
            },
            500,
          );
        }
        return createJsonResponse(VALID_PREVIEW);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    // 1. Archivo > 10 MB rechazado en cliente antes de leer o llamar a la API
    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const oversizedFile = new File(["{}"], "enorme.json", {
      type: "application/json",
    });
    Object.defineProperty(oversizedFile, "size", {
      value: 10 * 1024 * 1024 + 1,
    });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(
      await screen.findByText(/supera el tamaño máximo permitido \(10 MB\)/i),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        (call) => String(call[0]) === "/api/backup/preview",
      ),
    ).toBe(false);

    // 2. Error en /api/backup/export muestra InlineBanner con el mensaje del servidor
    await user.click(
      screen.getByRole("button", { name: /Exportar copia JSON/i }),
    );
    expect(
      await screen.findByText("Error temporal al generar el archivo JSON"),
    ).toBeInTheDocument();

    // 3. Error HTTP en /api/backup/preview muestra InlineBanner y botón Reintentar recupera la vista previa
    const validFile = new File(
      [JSON.stringify(SAMPLE_BACKUP)],
      "valido.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    expect(
      await screen.findByText("Fallo temporal al analizar la copia"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByRole("table", {
        name: /Comparativa de datos del backup/i,
      }),
    ).toBeInTheDocument();
  });

  it("BackupCard muestra aviso de retrocompatibilidad cuando previsualiza una copia schemaVersion 1 y permite restaurar", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(VALID_V1_PREVIEW);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const v1File = new File(
      [JSON.stringify({ schemaVersion: 1, data: {} })],
      "backup-v1.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [v1File] } });

    expect(
      await screen.findByText(/Copia v1 \(retrocompatible\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/índice base MSCI World \(2001–2025\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/objetivos de cubos por defecto/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Restaurar copia/i }),
    ).toBeEnabled();
  });

  it("BackupCard muestra aviso de retrocompatibilidad cuando previsualiza una copia schemaVersion 2 y permite restaurar", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(VALID_V2_PREVIEW);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const v2File = new File(
      [JSON.stringify({ schemaVersion: 2, data: {} })],
      "backup-v2.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [v2File] } });

    expect(
      await screen.findByText(/Copia v2 \(retrocompatible\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/se limpiará la Watchlist previa/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Restaurar copia/i }),
    ).toBeEnabled();
  });

  it("BackupCard muestra aviso de retrocompatibilidad cuando previsualiza una copia schemaVersion 3 y permite restaurar", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "/api/settings/catalog-options") {
        return createJsonResponse(DEFAULT_CATALOG_OPTIONS);
      }
      if (url === "/api/backup/preview") {
        return createJsonResponse(VALID_V3_PREVIEW);
      }
      return createJsonResponse(DEFAULT_SETTINGS);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSettingsPage();
    await screen.findByText(/Copia de Seguridad Portable JSON/i);

    const fileInput = screen.getByLabelText(/Seleccionar archivo JSON/i);
    const v3File = new File(
      [JSON.stringify({ schemaVersion: 3, data: {} })],
      "backup-v3.json",
      { type: "application/json" },
    );
    fireEvent.change(fileInput, { target: { files: [v3File] } });

    expect(
      await screen.findByText(/Copia v3 \(retrocompatible\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/objetivos por defecto/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Restaurar copia/i }),
    ).toBeEnabled();
  });
});
