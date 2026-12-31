import { afterEach, describe, expect, it, vi } from "vitest";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import { ApiClientError } from "@/ui/api/http-client";
import {
  BACKUP_COUNT_ITEMS,
  buildBackupFilename,
  extractApiValidationErrors,
  formatBackupDateTime,
  formatIntegerCount,
  parseBackupJsonText,
  readFileAsText,
  triggerJsonDownload,
} from "@/ui/features/settings/utils";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const SAMPLE_BACKUP: BackupFileDto = {
  schemaVersion: 4,
  exportedAt: "2026-12-19T10:15:00.000Z",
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

describe("settings/utils", () => {
  it("BACKUP_COUNT_ITEMS incluye las 6 colecciones patrimoniales, objetivos de cubos, las 3 de Análisis y las 5 de Watchlist", () => {
    expect(BACKUP_COUNT_ITEMS.map((item) => item.key)).toEqual([
      "accounts",
      "vehicles",
      "monthlyFlows",
      "valuations",
      "transactions",
      "goals",
      "bucketTargets",
      "analysisInstruments",
      "instrumentAnnualReturns",
      "instrumentMonthlyReturns",
      "watchlistInstruments",
      "watchlistLinks",
      "watchlistTags",
      "watchlistAnnualReturns",
      "watchlistMonthlyReturns",
      "instrumentXraySnapshots",
      "instrumentDividendSnapshots",
      "stressTestAssumptions",
      "stressTestCustomCrises",
      "catalogOptions",
      "retirementScenarios",
      "marketFundSheets",
      "marketFundMonthlyQuotes",
    ]);
  });
  it("buildBackupFilename genera el nombre finanzas-backup-YYYY-MM-DD.json", () => {
    expect(buildBackupFilename("2026-12-02T18:45:00.000Z")).toBe(
      "finanzas-backup-2026-12-02.json",
    );
  });

  it("triggerJsonDownload crea un Blob JSON, dispara la descarga y revoca el ObjectURL", async () => {
    const createObjectUrlMock = vi.fn(
      (_blob: Blob) => "blob:http://localhost/backup-123",
    );
    const revokeObjectUrlMock = vi.fn();

    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const appendSpy = vi.spyOn(document.body, "appendChild");

    triggerJsonDownload(SAMPLE_BACKUP, "finanzas-backup-2026-12-19.json");

    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    const capturedBlob = createObjectUrlMock.mock.calls[0]?.[0];
    expect(capturedBlob).toBeInstanceOf(Blob);
    expect(capturedBlob?.type).toBe("application/json");
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith(
      "blob:http://localhost/backup-123",
    );

    const anchorNode = appendSpy.mock.calls[0]?.[0];
    expect(anchorNode).toBeInstanceOf(HTMLAnchorElement);
    if (anchorNode instanceof HTMLAnchorElement) {
      expect(anchorNode.download).toBe("finanzas-backup-2026-12-19.json");
      expect(anchorNode.href).toBe("blob:http://localhost/backup-123");
      expect(anchorNode.isConnected).toBe(false);
    }

    if (capturedBlob !== undefined) {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("read error"));
        reader.readAsText(capturedBlob, "utf-8");
      });
      const parsed: unknown = JSON.parse(content);
      expect(parsed).toEqual(SAMPLE_BACKUP);
    }
  });

  it("readFileAsText lee el contenido UTF-8 de un File usando FileReader", async () => {
    const file = new File(
      [JSON.stringify({ schemaVersion: 1, label: "Ahorro €" })],
      "backup.json",
      { type: "application/json" },
    );

    const text = await readFileAsText(file);
    expect(JSON.parse(text)).toEqual({ schemaVersion: 1, label: "Ahorro €" });
  });

  it("readFileAsText rechaza con mensaje legible si FileReader falla", async () => {
    class FailingFileReader {
      result: string | ArrayBuffer | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      readAsText(): void {
        queueMicrotask(() => {
          this.onerror?.();
        });
      }
    }

    vi.stubGlobal("FileReader", FailingFileReader);

    const file = new File(["{}"], "corrupto.json", {
      type: "application/json",
    });

    await expect(readFileAsText(file)).rejects.toThrow(
      /No se pudo leer el archivo seleccionado/i,
    );
  });

  it("parseBackupJsonText acepta JSON válido y rechaza archivos vacíos o corruptos", () => {
    const valid = parseBackupJsonText('{"schemaVersion":1}');
    expect(valid).toEqual({ ok: true, data: { schemaVersion: 1 } });

    const empty = parseBackupJsonText("   ");
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error).toMatch(/vacío/i);
    }

    const malformed = parseBackupJsonText("{ invalid json");
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.error).toMatch(/JSON válido/i);
    }
  });

  it("formatBackupDateTime y formatIntegerCount formatean valores en es-ES", () => {
    expect(formatBackupDateTime("2026-12-02T10:30:00.000Z")).toMatch(/2026/);
    expect(formatBackupDateTime("fecha-invalida")).toBe("fecha-invalida");
    expect(formatIntegerCount(0)).toBe("0");
    expect(formatIntegerCount(12500)).toBe("12.500");
  });

  it("extractApiValidationErrors extrae details.errors de ApiClientError cuando existen", () => {
    const apiError = new ApiClientError(
      400,
      "VALIDATION_ERROR",
      "El archivo de backup contiene errores",
      {
        errors: [
          "schemaVersion inválido",
          "monthlyFlow referencia cuenta inexistente",
        ],
      },
    );

    expect(extractApiValidationErrors(apiError)).toEqual([
      "schemaVersion inválido",
      "monthlyFlow referencia cuenta inexistente",
    ]);
    expect(extractApiValidationErrors(new Error("otro"))).toEqual([]);
  });
});
