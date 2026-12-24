import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  BackupFileDto,
  ImportBackupResponseDto,
  PreviewBackupImportResponseDto,
} from "@/shared/contracts/backup.contract";
import type {
  AppSettingsDto,
  LoadDemoDataResponseDto,
  ResetAppDataResponseDto,
} from "@/shared/contracts/settings.contract";
import { SettingsPage } from "@/ui/features/settings/SettingsPage";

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

const DEFAULT_SETTINGS: AppSettingsDto = {
  currency: "EUR",
  anomalyThresholdPct: 25,
  anomalyAlertsEnabled: true,
  lastBackupAt: null,
  updatedAt: "2026-12-19T10:00:00.000Z",
};

const SAMPLE_BACKUP: BackupFileDto = {
  schemaVersion: 4,
  exportedAt: "2026-12-19T12:30:00.000Z",
  appVersion: "1.0.0",
  data: {
    settings: {
      currency: "EUR",
      anomalyThresholdPct: 25,
      anomalyAlertsEnabled: true,
    },
    accounts: [],
    monthlyFlows: [],
    vehicles: [],
    valuations: [],
    transactions: [],
    goals: [],
    analysisInstruments: [],
    instrumentAnnualReturns: [],
    instrumentMonthlyReturns: [],
    watchlistInstruments: [],
    watchlistLinks: [],
    watchlistTags: [],
    watchlistAnnualReturns: [],
    watchlistMonthlyReturns: [],
    bucketTargets: [],
  },
};

const VALID_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: true,
  schemaVersion: 4,
  exportedAt: "2026-12-19T12:30:00.000Z",
  incomingCounts: {
    accounts: 3,
    monthlyFlows: 18,
    vehicles: 4,
    valuations: 24,
    transactions: 9,
    goals: 3,
    analysisInstruments: 4,
    instrumentAnnualReturns: 41,
    instrumentMonthlyReturns: 33,
    watchlistInstruments: 5,
    watchlistLinks: 7,
    watchlistTags: 11,
    watchlistAnnualReturns: 49,
    watchlistMonthlyReturns: 34,
    bucketTargets: 4,
  },
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 0,
    valuations: 0,
    transactions: 0,
    goals: 1,
    analysisInstruments: 1,
    instrumentAnnualReturns: 25,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 1,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 25,
    watchlistMonthlyReturns: 0,
    bucketTargets: 0,
  },
  errors: [],
};

const VALID_V1_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: true,
  schemaVersion: 1,
  exportedAt: "2026-10-01T10:00:00.000Z",
  incomingCounts: {
    accounts: 2,
    monthlyFlows: 6,
    vehicles: 2,
    valuations: 6,
    transactions: 3,
    goals: 1,
    analysisInstruments: 0,
    instrumentAnnualReturns: 0,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 0,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 0,
    watchlistMonthlyReturns: 0,
    bucketTargets: 0,
  },
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 0,
    valuations: 0,
    transactions: 0,
    goals: 1,
    analysisInstruments: 1,
    instrumentAnnualReturns: 25,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 1,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 25,
    watchlistMonthlyReturns: 0,
    bucketTargets: 4,
  },
  errors: [],
};

const VALID_V2_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: true,
  schemaVersion: 2,
  exportedAt: "2026-11-10T10:00:00.000Z",
  incomingCounts: {
    accounts: 2,
    monthlyFlows: 6,
    vehicles: 2,
    valuations: 6,
    transactions: 3,
    goals: 1,
    analysisInstruments: 4,
    instrumentAnnualReturns: 41,
    instrumentMonthlyReturns: 33,
    watchlistInstruments: 0,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 0,
    watchlistMonthlyReturns: 0,
    bucketTargets: 0,
  },
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 0,
    valuations: 0,
    transactions: 0,
    goals: 1,
    analysisInstruments: 1,
    instrumentAnnualReturns: 25,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 1,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 25,
    watchlistMonthlyReturns: 0,
    bucketTargets: 4,
  },
  errors: [],
};

const VALID_V3_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: true,
  schemaVersion: 3,
  exportedAt: "2026-11-25T10:00:00.000Z",
  incomingCounts: {
    accounts: 2,
    monthlyFlows: 6,
    vehicles: 2,
    valuations: 6,
    transactions: 3,
    goals: 1,
    analysisInstruments: 4,
    instrumentAnnualReturns: 41,
    instrumentMonthlyReturns: 33,
    watchlistInstruments: 5,
    watchlistLinks: 7,
    watchlistTags: 9,
    watchlistAnnualReturns: 49,
    watchlistMonthlyReturns: 33,
    bucketTargets: 0,
  },
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 0,
    valuations: 0,
    transactions: 0,
    goals: 1,
    analysisInstruments: 1,
    instrumentAnnualReturns: 25,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 1,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 25,
    watchlistMonthlyReturns: 0,
    bucketTargets: 4,
  },
  errors: [],
};

const INVALID_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: false,
  schemaVersion: 4,
  exportedAt: "2026-12-19T12:30:00.000Z",
  incomingCounts: null,
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 0,
    valuations: 0,
    transactions: 0,
    goals: 1,
    analysisInstruments: 1,
    instrumentAnnualReturns: 25,
    instrumentMonthlyReturns: 0,
    watchlistInstruments: 1,
    watchlistLinks: 0,
    watchlistTags: 0,
    watchlistAnnualReturns: 25,
    watchlistMonthlyReturns: 0,
    bucketTargets: 0,
  },
  errors: [
    "monthlyFlows[0]: accountId no existe en data.accounts",
    "valuations[1]: vehicleId no existe en data.vehicles",
  ],
};

const IMPORT_RESPONSE: ImportBackupResponseDto = {
  imported: true,
  counts: {
    accounts: 3,
    monthlyFlows: 18,
    vehicles: 4,
    valuations: 24,
    transactions: 9,
    goals: 3,
    analysisInstruments: 4,
    instrumentAnnualReturns: 41,
    instrumentMonthlyReturns: 33,
    watchlistInstruments: 5,
    watchlistLinks: 7,
    watchlistTags: 11,
    watchlistAnnualReturns: 49,
    watchlistMonthlyReturns: 34,
    bucketTargets: 4,
  },
};

const DEMO_RESPONSE: LoadDemoDataResponseDto = {
  loaded: true,
  counts: {
    accounts: 3,
    monthlyFlows: 18,
    vehicles: 4,
    valuations: 24,
    transactions: 8,
    goals: 3,
    analysisInstruments: 4,
    instrumentAnnualReturns: 41,
    instrumentMonthlyReturns: 33,
    watchlistInstruments: 5,
    watchlistLinks: 7,
    watchlistTags: 9,
    watchlistAnnualReturns: 49,
    watchlistMonthlyReturns: 33,
    bucketTargets: 4,
  },
};

const RESET_RESPONSE: ResetAppDataResponseDto = {
  reset: true,
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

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
      <SettingsPage />
    </QueryClientProvider>,
  );

  return { queryClient, ...view };
}

describe("SettingsPage", () => {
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
      .mockResolvedValueOnce(createJsonResponse(DEFAULT_SETTINGS));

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

  it("DangerZoneCard carga datos demo tras ConfirmDialog y exige escribir BORRAR para resetear, invalidando caché global", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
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
        expect.objectContaining({ method: "POST" }),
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
        expect.objectContaining({ method: "POST" }),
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

  it("BackupCard rechaza en cliente archivos > 10 MB sin llamar a la API, y muestra banners de error con Reintentar en preview y error en export", async () => {
    const user = userEvent.setup();
    let previewAttempts = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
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

  it("DangerZoneCard muestra el error del servidor en InlineBanner si falla el reset", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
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

  it("BackupCard muestra aviso de retrocompatibilidad cuando previsualiza una copia schemaVersion 1 y permite restaurar", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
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
