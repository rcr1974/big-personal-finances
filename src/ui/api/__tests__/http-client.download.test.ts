import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  apiDownloadBlob,
  resetClientBootstrapStateForTests,
} from "@/ui/api/http-client";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("apiDownloadBlob — descarga binaria autenticada y errores seguros", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetClientBootstrapStateForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("envía credentials same-origin y cabecera X-Cierre-Client: web y extrae filename seguro", async () => {
    const payload = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(payload, {
        status: 200,
        headers: {
          "Content-Type": XLSX_MIME,
          "Content-Disposition":
            'attachment; filename="fintrack-libro-contable-2026-12.xlsx"',
        },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await apiDownloadBlob("/api/reports/ledger.xlsx?asOfMonth=2026-12");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/reports/ledger.xlsx?asOfMonth=2026-12");
    expect(init?.credentials).toBe("same-origin");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Cierre-Client")).toBe("web");

    expect(result.filename).toBe("fintrack-libro-contable-2026-12.xlsx");
    expect(result.contentType).toBe(XLSX_MIME);
    expect(result.blob.size).toBe(4);
  });

  it("descarta nombres inseguros o con path traversal en Content-Disposition", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: {
          "Content-Type": XLSX_MIME,
          "Content-Disposition": 'attachment; filename="../secret.xlsx"',
        },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await apiDownloadBlob("/api/reports/ledger.xlsx");

    expect(result.filename).toBeNull();
    expect(result.blob.size).toBe(3);
  });

  it("reintenta automáticamente una vez tras 401 invocando POST /api/auth/bootstrap", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "UNAUTHORIZED",
            message: "Sesión local expirada",
          }),
          {
            status: 401,
            headers: { "Content-Type": "application/json" },
          },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(new Uint8Array([0x50, 0x4b]), {
          status: 200,
          headers: {
            "Content-Type": XLSX_MIME,
            "Content-Disposition":
              'attachment; filename="fintrack-libro-contable-2026-12.xlsx"',
          },
        }),
      );
    globalThis.fetch = fetchMock;

    const result = await apiDownloadBlob("/api/reports/ledger.xlsx");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/auth/bootstrap");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("POST");
    expect(result.filename).toBe("fintrack-libro-contable-2026-12.xlsx");
    expect(result.blob.size).toBe(2);
  });

  it("no entra en bucle si el reintento tras bootstrap también devuelve 401", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: "UNAUTHORIZED", message: "No autorizado" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: "UNAUTHORIZED", message: "No autorizado" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      );
    globalThis.fetch = fetchMock;

    await expect(apiDownloadBlob("/api/reports/ledger.xlsx")).rejects.toThrow(
      ApiClientError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("parsea errores ApiErrorSchema en respuestas 400/500 y aplica fallback limpio si no es JSON", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "VALIDATION_ERROR",
            message: "El mes de corte no puede ser futuro",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response("Internal Server Error", {
          status: 500,
          headers: { "Content-Type": "text/plain" },
        }),
      );
    globalThis.fetch = fetchMock;

    await expect(
      apiDownloadBlob("/api/reports/ledger.xlsx?asOfMonth=2099-01"),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "El mes de corte no puede ser futuro",
    });

    await expect(
      apiDownloadBlob("/api/reports/ledger.xlsx"),
    ).rejects.toMatchObject({
      status: 500,
      code: "HTTP_ERROR",
    });
  });
});
