import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ApiClientError,
  apiFetch,
  bootstrapSession,
  logoutSession,
  resetClientBootstrapStateForTests,
} from "@/ui/api/http-client";

describe("http-client — validación segura de respuestas y bootstrap con nonce", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetClientBootstrapStateForTests();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("apiFetch captura errores de esquema con safeParse y lanza ApiClientError limpio sin volcar ZodError crudo", async () => {
    globalThis.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ wrongField: 123 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const schema = z.object({ id: z.string().uuid() });

    await expect(apiFetch("/api/test", schema)).rejects.toThrow(ApiClientError);

    try {
      await apiFetch("/api/test", schema);
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ApiClientError);
      const apiErr = error as ApiClientError;
      expect(apiErr.code).toBe("INVALID_RESPONSE");
      expect(apiErr.message).not.toContain("invalid_type");
      expect(apiErr.message).not.toContain("wrongField");
    }
  });

  it("bootstrapSession extrae #bootstrap=<nonce>, limpia el hash con replaceState y lo envía una sola vez", async () => {
    const nonce = "f".repeat(64);
    window.history.replaceState(null, "", `/dashboard?tab=1#bootstrap=${nonce}`);

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock;

    await bootstrapSession();

    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/dashboard");
    expect(window.location.search).toBe("?tab=1");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const firstHeaders = new Headers(firstInit?.headers);
    expect(firstHeaders.get("X-Cierre-Client")).toBe("web");
    expect(firstHeaders.get("X-Cierre-Bootstrap-Nonce")).toBe(nonce);

    // Segunda llamada (ej. reintento): el nonce ya fue consumido y no se reenvía
    await bootstrapSession();
    const secondInit = fetchMock.mock.calls[1]?.[1] as RequestInit | undefined;
    const secondHeaders = new Headers(secondInit?.headers);
    expect(secondHeaders.get("X-Cierre-Bootstrap-Nonce")).toBeNull();
  });

  it("bootstrapSession tolera #bootstrap= con percent-encoding malformado sin lanzar URIError y limpia igualmente el hash", async () => {
    window.history.replaceState(null, "", "/dashboard?tab=2#bootstrap=%E0%A4%A");

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock;

    await expect(bootstrapSession()).resolves.toBeUndefined();

    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/dashboard");
    expect(window.location.search).toBe("?tab=2");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Cierre-Client")).toBe("web");
    expect(headers.get("X-Cierre-Bootstrap-Nonce")).toBeNull();
  });

  it("logoutSession invoca POST /api/auth/logout con cabecera X-Cierre-Client: web", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock;

    await logoutSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/logout");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Cierre-Client")).toBe("web");
  });
});
