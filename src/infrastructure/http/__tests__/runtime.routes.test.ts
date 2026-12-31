import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { httpLogger } from "@/infrastructure/http/logger";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { ShutdownResponseSchema } from "@/shared/contracts/shutdown.contract";

describe("Runtime local único: POST /api/shutdown, 404 API y SPA fallback", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTempStaticDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cierre-static-test-"));
    tempDirs.push(dir);
    fs.writeFileSync(
      path.join(dir, "index.html"),
      "<!doctype html><html><body><div id=\"root\">Cierre SPA</div></body></html>",
      "utf8",
    );
    fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "assets", "app.js"),
      "console.log('cierre-bundle');",
      "utf8",
    );
    return dir;
  }

  it("POST /api/shutdown exige sesión válida y cabecera anti-CSRF", async () => {
    const onShutdown = vi.fn();
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      onShutdown,
      shutdownDelayMs: 0,
    });

    const noCsrf = await app.request("/api/shutdown", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(noCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");

    const noCookie = await app.request("/api/shutdown", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(noCookie.status).toBe(401);
    expect(ApiErrorSchema.parse(await noCookie.json()).code).toBe(
      "UNAUTHORIZED",
    );
    expect(onShutdown).not.toHaveBeenCalled();
  });

  it("POST /api/shutdown responde 200 { shuttingDown: true } e invoca onShutdown una sola vez", async () => {
    const onShutdown = vi.fn();
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      onShutdown,
      shutdownDelayMs: 10,
    });

    const firstRes = await app.request("/api/shutdown", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(firstRes.status).toBe(200);
    const parsedFirst = ShutdownResponseSchema.parse(await firstRes.json());
    expect(parsedFirst).toEqual({ shuttingDown: true });

    const secondRes = await app.request("/api/shutdown", {
      method: "POST",
      headers: authHeaders(),
    });
    expect(secondRes.status).toBe(200);
    expect(ShutdownResponseSchema.parse(await secondRes.json())).toEqual({
      shuttingDown: true,
    });

    await vi.waitFor(() => {
      expect(onShutdown).toHaveBeenCalledTimes(1);
    });
  });

  it("GET /api/ruta-inexistente devuelve 404 JSON (ApiErrorSchema) incluso con staticDir activo", async () => {
    const staticDir = createTempStaticDir();
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      staticDir,
    });

    const res = await app.request("/api/ruta-inexistente", {
      headers: authHeaders(),
    });

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    const parsed = ApiErrorSchema.parse(await res.json());
    expect(parsed.code).toBe("NOT_FOUND");
  });

  it("sirve archivos estáticos reales y devuelve index.html como SPA fallback en rutas no-API", async () => {
    const staticDir = createTempStaticDir();
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      staticDir,
    });

    const rootRes = await app.request("/", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get("content-type")).toContain("text/html");
    expect(await rootRes.text()).toContain("Cierre SPA");

    const accountsRes = await app.request("/accounts", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(accountsRes.status).toBe(200);
    expect(accountsRes.headers.get("content-type")).toContain("text/html");
    expect(await accountsRes.text()).toContain("Cierre SPA");

    const vehicleDetailRes = await app.request("/portfolio/abc", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(vehicleDetailRes.status).toBe(200);
    expect(vehicleDetailRes.headers.get("content-type")).toContain("text/html");
    expect(await vehicleDetailRes.text()).toContain("Cierre SPA");

    const assetRes = await app.request("/assets/app.js", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(assetRes.status).toBe(200);
    expect(await assetRes.text()).toContain("cierre-bundle");

    const missingAssetRes = await app.request("/assets/inexistente.js", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(missingAssetRes.status).toBe(404);
  });

  it("bloquea dotfiles (/.env, /.git/config, /assets/.secret) con 404 sin devolver SPA fallback", async () => {
    const staticDir = createTempStaticDir();
    fs.writeFileSync(path.join(staticDir, ".env"), "SECRET=123", "utf8");
    fs.writeFileSync(
      path.join(staticDir, "assets", ".secret"),
      "TOP_SECRET",
      "utf8",
    );

    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      staticDir,
    });

    const envRes = await app.request("/.env", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(envRes.status).toBe(404);
    expect(await envRes.text()).not.toContain("SECRET=123");

    const hiddenAssetRes = await app.request("/assets/.secret", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(hiddenAssetRes.status).toBe(404);
    expect(await hiddenAssetRes.text()).not.toContain("TOP_SECRET");

    const gitConfigRes = await app.request("/.git/config", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(gitConfigRes.status).toBe(404);
  });

  it("cachea index.html en memoria al arrancar y registra errores de onShutdown mediante httpLogger sin console.error crudo", async () => {
    const staticDir = createTempStaticDir();
    const loggerSpy = vi.spyOn(httpLogger, "error").mockImplementation(() => {});
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const app = createApp({
        sessionToken: TEST_SESSION_TOKEN,
        staticDir,
        shutdownDelayMs: 0,
        onShutdown: () => Promise.reject(new Error("boom-internal-secret")),
      });

      // Borramos index.html del disco tras inicializar para comprobar caché en memoria
      fs.rmSync(path.join(staticDir, "index.html"));
      const spaRes = await app.request("/accounts", {
        headers: { Host: "127.0.0.1:3456" },
      });
      expect(spaRes.status).toBe(200);
      expect(await spaRes.text()).toContain("Cierre SPA");

      const shutdownRes = await app.request("/api/shutdown", {
        method: "POST",
        headers: authHeaders(),
      });
      expect(shutdownRes.status).toBe(200);

      await vi.waitFor(() => {
        expect(loggerSpy).toHaveBeenCalledWith("shutdown_callback_failed", {
          errorName: "Error",
        });
      });
      expect(consoleSpy).not.toHaveBeenCalled();
    } finally {
      loggerSpy.mockRestore();
      consoleSpy.mockRestore();
    }
  });
});
