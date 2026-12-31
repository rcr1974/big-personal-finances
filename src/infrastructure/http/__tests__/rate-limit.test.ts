import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { httpLogger } from "@/infrastructure/http/logger";
import { createRateLimitMiddleware } from "@/infrastructure/http/middleware/rate-limit";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("Middleware HTTP de rate limiting (SEC-08)", () => {
  it("devuelve 429 TOO_MANY_REQUESTS con Retry-After al superar el límite y resetea al vencer la ventana", async () => {
    let nowMs = 1_000_000;
    const warnSpy = vi.spyOn(httpLogger, "warn").mockImplementation(() => { });

    try {
      const app = new Hono<AppEnv>();
      app.use(
        "/api/test",
        createRateLimitMiddleware({
          bucket: "test_bucket",
          maxRequests: 2,
          windowMs: 10_000,
          now: () => nowMs,
        }),
      );
      app.get("/api/test", (c) => c.json({ ok: true }));

      const r1 = await app.request("/api/test");
      expect(r1.status).toBe(200);

      nowMs += 1_000;
      const r2 = await app.request("/api/test");
      expect(r2.status).toBe(200);

      nowMs += 1_000;
      const r3 = await app.request("/api/test");
      expect(r3.status).toBe(429);

      const retryAfter = Number.parseInt(
        r3.headers.get("retry-after") ?? "0",
        10,
      );
      expect(retryAfter).toBeGreaterThanOrEqual(1);
      expect(retryAfter).toBeLessThanOrEqual(10);

      const payload = ApiErrorSchema.parse(await r3.json());
      expect(payload.code).toBe("TOO_MANY_REQUESTS");
      expect(warnSpy).toHaveBeenCalledWith(
        "rate_limited",
        expect.objectContaining({
          bucket: "test_bucket",
          method: "GET",
          path: "/api/test",
        }),
      );

      // Tras avanzar la ventana, vuelve a aceptar solicitudes
      nowMs += 10_001;
      const r4 = await app.request("/api/test");
      expect(r4.status).toBe(200);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("evita crecimiento ilimitado en memoria purgando claves antiguas cuando se alcanza maxEntries", async () => {
    let nowMs = 5_000;
    let keyIndex = 0;

    const app = new Hono<AppEnv>();
    app.use(
      "/api/bounded",
      createRateLimitMiddleware({
        bucket: "bounded_bucket",
        maxRequests: 1,
        windowMs: 60_000,
        maxEntries: 3,
        now: () => nowMs,
        keyFn: () => `key-${keyIndex}`,
      }),
    );
    app.get("/api/bounded", (c) => c.json({ ok: true }));

    for (let i = 1; i <= 5; i += 1) {
      keyIndex = i;
      nowMs += 10;
      const res = await app.request("/api/bounded");
      expect(res.status).toBe(200);
    }

    // La clave 5 sigue en el mapa y debe ser bloqueada en su segundo intento
    keyIndex = 5;
    const blocked = await app.request("/api/bounded");
    expect(blocked.status).toBe(429);
  });

  it("aplica rate limiting en createApp sobre bootstrap, market-data, suggest-valuations, backup, settings/reset y shutdown sin afectar /api/health", async () => {
    let nowMs = 2_000_000;
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      onShutdown: () => undefined,
      shutdownDelayMs: 0,
      rateLimit: {
        now: () => nowMs,
        overrides: {
          auth_bootstrap: { maxRequests: 1, windowMs: 60_000 },
          market_data: { maxRequests: 1, windowMs: 60_000 },
          suggest_valuations: { maxRequests: 1, windowMs: 60_000 },
          backup: { maxRequests: 1, windowMs: 60_000 },
          settings_destructive: { maxRequests: 1, windowMs: 60_000 },
          shutdown: { maxRequests: 1, windowMs: 60_000 },
        },
      },
    });

    // /api/health nunca se limita
    for (let i = 0; i < 4; i += 1) {
      const health = await app.request("/api/health", {
        headers: { Host: "127.0.0.1:3456" },
      });
      expect(health.status).toBe(200);
    }

    // 1) /api/auth/bootstrap
    const boot1 = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(boot1.status).toBe(204);

    const boot2 = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(boot2.status).toBe(429);
    expect(boot2.headers.get("retry-after")).not.toBeNull();

    // 2) /api/market-data/* (aunque no haya container devuelve 404 en el 1º y 429 en el 2º)
    const md1 = await app.request("/api/market-data/yahoo/search?q=VWCE", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(md1.status).not.toBe(429);
    const md2 = await app.request("/api/market-data/yahoo/search?q=VWCE", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(md2.status).toBe(429);

    // 3) /api/monthly-close/suggest-valuations
    const sv1 = await app.request("/api/monthly-close/suggest-valuations", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ yearMonth: "2026-01" }),
    });
    expect(sv1.status).not.toBe(429);
    const sv2 = await app.request("/api/monthly-close/suggest-valuations", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ yearMonth: "2026-01" }),
    });
    expect(sv2.status).toBe(429);

    // 4) /api/backup/*
    const bk1 = await app.request("/api/backup/export", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(bk1.status).not.toBe(429);
    const bk2 = await app.request("/api/backup/export", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(bk2.status).toBe(429);

    // 5) /api/settings/reset
    const rs1 = await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ confirmation: "BORRAR" }),
    });
    expect(rs1.status).not.toBe(429);
    const rs2 = await app.request("/api/settings/reset", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ confirmation: "BORRAR" }),
    });
    expect(rs2.status).toBe(429);

    // 6) /api/shutdown
    const sh1 = await app.request("/api/shutdown", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
      }),
    });
    expect(sh1.status).toBe(200);
    const sh2 = await app.request("/api/shutdown", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
      }),
    });
    expect(sh2.status).toBe(429);

    // Avanzando la ventana, vuelve a permitir
    nowMs += 60_001;
    const boot3 = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(boot3.status).toBe(204);
  });

  it("aplica rate limiting compute_heavy en evaluate/import-csv y static_assets en estáticos (F-07)", async () => {
    const nowMs = 3_000_000;
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      staticDir: process.cwd(),
      rateLimit: {
        now: () => nowMs,
        overrides: {
          compute_heavy: { maxRequests: 1, windowMs: 60_000 },
          static_assets: { maxRequests: 2, windowMs: 60_000 },
        },
      },
    });

    const expectRateLimited = async (res: Response): Promise<void> => {
      expect(res.status).toBe(429);
      const retryAfter = Number.parseInt(
        res.headers.get("retry-after") ?? "0",
        10,
      );
      expect(retryAfter).toBeGreaterThanOrEqual(1);
      const payload = ApiErrorSchema.parse(await res.json());
      expect(payload.code).toBe("TOO_MANY_REQUESTS");
    };

    const postJson = (path: string): Promise<Response> =>
      Promise.resolve(
        app.request(path, {
          method: "POST",
          headers: authHeaders({
            Host: "127.0.0.1:3456",
            Origin: "http://127.0.0.1:3456",
            "Content-Type": "application/json",
          }),
          body: JSON.stringify({}),
        }),
      );

    const eval1 = await postJson("/api/retirement/evaluate");
    expect(eval1.status).not.toBe(429);

    await expectRateLimited(await postJson("/api/stress-test/evaluate"));
    await expectRateLimited(
      await postJson("/api/instruments/inst-1/import-csv/preview"),
    );
    await expectRateLimited(
      await postJson("/api/instruments/inst-1/import-csv/apply"),
    );
    await expectRateLimited(
      await postJson("/api/watchlist/wl-1/import-csv/preview"),
    );
    await expectRateLimited(
      await postJson("/api/watchlist/wl-1/import-csv/apply"),
    );

    const static1 = await app.request("/dashboard", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(static1.status).not.toBe(429);
    const static2 = await app.request("/accounts", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(static2.status).not.toBe(429);
    const static3 = await app.request("/portfolio", {
      headers: { Host: "127.0.0.1:3456" },
    });
    await expectRateLimited(static3);
  });

  it("aplica bucket base api_general a rutas autenticadas /api/* sin bloquear /api/health ni /api/auth/bootstrap (SEC-06)", async () => {
    const nowMs = 4_000_000;
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      rateLimit: {
        now: () => nowMs,
        overrides: {
          api_general: { maxRequests: 3, windowMs: 60_000 },
          auth_bootstrap: { maxRequests: 10, windowMs: 60_000 },
        },
      },
    });

    // 1..3: rutas generales autenticadas pasan dentro del cupo api_general
    const r1 = await app.request("/api/instruments/analytics", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(r1.status).not.toBe(429);

    const r2 = await app.request("/api/watchlist/analytics", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(r2.status).not.toBe(429);

    const r3 = await app.request("/api/monthly-close/execute", {
      method: "POST",
      headers: authHeaders({
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({}),
    });
    expect(r3.status).not.toBe(429);

    // 4: la siguiente ruta general autenticada (p.ej. xray-overlap o logout) recibe 429
    const r4 = await app.request("/api/instruments/xray-overlap", {
      headers: authHeaders({ Host: "127.0.0.1:3456" }),
    });
    expect(r4.status).toBe(429);
    expect(r4.headers.get("retry-after")).not.toBeNull();
    expect(ApiErrorSchema.parse(await r4.json()).code).toBe(
      "TOO_MANY_REQUESTS",
    );

    // /api/health y /api/auth/bootstrap siguen disponibles al no depender de api_general
    const healthRes = await app.request("/api/health", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(healthRes.status).toBe(200);

    const bootRes = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(bootRes.status).toBe(204);
  });
});
