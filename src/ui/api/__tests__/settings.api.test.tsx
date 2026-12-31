import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import {
  settingsKeys,
  useExportBackup,
  useImportBackup,
  useLoadDemoData,
  usePreviewBackupImport,
  useResetAppData,
  useSettings,
  useUpdateSettings,
} from "@/ui/api/settings.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_SETTINGS: AppSettingsDto = {
  currency: "EUR",
  anomalyThresholdPct: 25,
  anomalyAlertsEnabled: true,
  lastBackupAt: "2026-12-02T10:30:00.000Z",
  updatedAt: "2026-12-02T10:30:00.000Z",
};

const SAMPLE_BACKUP: BackupFileDto = {
  schemaVersion: 4,
  exportedAt: "2026-12-19T12:00:00.000Z",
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

const SAMPLE_PREVIEW: PreviewBackupImportResponseDto = {
  isValid: true,
  schemaVersion: 4,
  exportedAt: "2026-12-19T12:00:00.000Z",
  incomingCounts: {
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
    instrumentXraySnapshots: 0,
    instrumentDividendSnapshots: 0,
    stressTestAssumptions: 0,
    stressTestCustomCrises: 0,
    catalogOptions: 0,
    retirementScenarios: 0,
    marketFundSheets: 0,
    marketFundMonthlyQuotes: 0,
  },
  currentCounts: {
    accounts: 1,
    monthlyFlows: 2,
    vehicles: 1,
    valuations: 2,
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
    instrumentXraySnapshots: 0,
    instrumentDividendSnapshots: 0,
    stressTestAssumptions: 0,
    stressTestCustomCrises: 0,
    catalogOptions: 0,
    retirementScenarios: 0,
    marketFundSheets: 0,
    marketFundMonthlyQuotes: 0,
  },
  errors: [],
};

const SAMPLE_IMPORT_RESPONSE: ImportBackupResponseDto = {
  imported: true,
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
    instrumentXraySnapshots: 0,
    instrumentDividendSnapshots: 0,
    stressTestAssumptions: 0,
    stressTestCustomCrises: 0,
    catalogOptions: 0,
    retirementScenarios: 0,
    marketFundSheets: 0,
    marketFundMonthlyQuotes: 0,
  },
};

const SAMPLE_DEMO_RESPONSE: LoadDemoDataResponseDto = {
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
    instrumentXraySnapshots: 0,
    instrumentDividendSnapshots: 0,
    stressTestAssumptions: 0,
    stressTestCustomCrises: 0,
    catalogOptions: 0,
    retirementScenarios: 0,
    marketFundSheets: 0,
    marketFundMonthlyQuotes: 0,
  },
};

const SAMPLE_RESET_RESPONSE: ResetAppDataResponseDto = {
  reset: true,
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("settings.api", () => {
  it("useSettings consulta GET /api/settings y valida la respuesta con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_SETTINGS),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useSettings(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({ credentials: "same-origin" }),
    );
    expect(result.current.data).toEqual(SAMPLE_SETTINGS);
  });

  it("useUpdateSettings invoca PATCH /api/settings e invalida settingsKeys.all", async () => {
    const updatedSettings: AppSettingsDto = {
      ...SAMPLE_SETTINGS,
      anomalyThresholdPct: 15,
      anomalyAlertsEnabled: false,
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(updatedSettings),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUpdateSettings(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync({
        anomalyThresholdPct: 15,
        anomalyAlertsEnabled: false,
      });
      expect(response).toEqual(updatedSettings);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          anomalyThresholdPct: 15,
          anomalyAlertsEnabled: false,
        }),
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: settingsKeys.all });
  });

  it("useExportBackup invoca GET /api/backup/export e invalida settingsKeys.all", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_BACKUP),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useExportBackup(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync();
      expect(response.schemaVersion).toBe(4);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/backup/export",
      expect.objectContaining({ method: "GET" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: settingsKeys.all });
  });

  it("usePreviewBackupImport invoca POST /api/backup/preview sin invalidar caché", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_PREVIEW),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => usePreviewBackupImport(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync(SAMPLE_BACKUP);
      expect(response.isValid).toBe(true);
      expect(response.incomingCounts?.accounts).toBe(3);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/backup/preview",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(SAMPLE_BACKUP),
      }),
    );
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("useImportBackup invoca POST /api/backup/import e invalida globalmente toda la caché", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_IMPORT_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(["dashboard"], { cached: true });
    queryClient.setQueryData(["accounts"], { cached: true });
    queryClient.setQueryData(["goals"], { cached: true });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useImportBackup(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync(SAMPLE_BACKUP);
      expect(response.imported).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/backup/import",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(SAMPLE_BACKUP),
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith();
    expect(queryClient.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["accounts"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
  });

  it("useLoadDemoData invoca POST /api/settings/demo-data e invalida globalmente toda la caché", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_DEMO_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(["dashboard"], { cached: true });
    queryClient.setQueryData(["portfolio"], { cached: true });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useLoadDemoData(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync({
        confirmOverwrite: true,
      });
      expect(response.loaded).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings/demo-data",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ confirmOverwrite: true }),
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith();
    expect(queryClient.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["portfolio"])?.isInvalidated).toBe(true);
  });

  it("useResetAppData invoca POST /api/settings/reset e invalida globalmente toda la caché", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_RESET_RESPONSE),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(["dashboard"], { cached: true });
    queryClient.setQueryData(settingsKeys.all, SAMPLE_SETTINGS);
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useResetAppData(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync({
        confirmation: "BORRAR",
      });
      expect(response.reset).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings/reset",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ confirmation: "BORRAR" }),
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith();
    expect(queryClient.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(settingsKeys.all)?.isInvalidated).toBe(
      true,
    );
  });
});
