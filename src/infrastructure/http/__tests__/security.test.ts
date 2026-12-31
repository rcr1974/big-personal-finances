import { describe, expect, it } from "vitest";
import { createSessionManager } from "@/infrastructure/http/middleware/session-auth";
import { createAuthRoutes } from "@/infrastructure/http/routes/auth.routes";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

const TEST_BOOTSTRAP_NONCE = "b".repeat(64);

describe("Seguridad OWASP y sesión local efímera", () => {
  it("añade cabeceras OWASP, no-store, object-src 'none', Permissions-Policy y sin HSTS en HTTP", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/health", {
      headers: { Host: "127.0.0.1:3456" },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("strict-transport-security")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
    const permissions = response.headers.get("permissions-policy") ?? "";
    expect(permissions).toContain("camera=()");
    expect(permissions).toContain("microphone=()");
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).not.toContain("fonts.googleapis.com");
    expect(csp).not.toContain("fonts.gstatic.com");
  });

  it("rechaza arrancar createApp con sessionToken o bootstrapNonce menor de 32 caracteres", () => {
    expect(() => createApp({ sessionToken: "corto" })).toThrow(/sessionToken/i);
    expect(() =>
      createApp({
        sessionToken: TEST_SESSION_TOKEN,
        bootstrapNonce: "corto",
      }),
    ).toThrow(/bootstrapNonce/i);
  });

  it("bloquea DNS Rebinding rechazando Host externo o ausente (cuando allowTestHost=false) con 403", async () => {
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      allowTestHost: false,
    });
    const evilHost = await app.request("/api/health", {
      headers: { Host: "evil.com" },
    });
    expect(evilHost.status).toBe(403);
    expect(ApiErrorSchema.parse(await evilHost.json()).code).toBe("FORBIDDEN");

    const missingHost = await app.request("/api/health");
    expect(missingHost.status).toBe(403);
    expect(ApiErrorSchema.parse(await missingHost.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("bloquea mutaciones sin cabecera X-Cierre-Client: web o sin Origin con 403 FORBIDDEN", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.post("/api/_test/write", (c) => c.json({ ok: true }));

    const noClientHeader = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
      },
    });
    expect(noClientHeader.status).toBe(403);
    expect(ApiErrorSchema.parse(await noClientHeader.json()).code).toBe(
      "FORBIDDEN",
    );

    const noOriginBootstrap = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(noOriginBootstrap.status).toBe(403);
    expect(ApiErrorSchema.parse(await noOriginBootstrap.json()).code).toBe(
      "FORBIDDEN",
    );

    const noOriginWrite = await app.request("/api/_test/write", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "X-Cierre-Client": "web",
      },
    });
    expect(noOriginWrite.status).toBe(403);
    expect(ApiErrorSchema.parse(await noOriginWrite.json()).code).toBe(
      "FORBIDDEN",
    );
  });

  it("rechaza Origin externo, Sec-Fetch-Site cross-site y :5173 salvo allowDevOrigins=true", async () => {
    const prodApp = createApp({ sessionToken: TEST_SESSION_TOKEN });

    const evilOrigin = await prodApp.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Origin: "https://evil.com",
      },
    });
    expect(evilOrigin.status).toBe(403);

    const viteOriginInProd = await prodApp.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Origin: "http://127.0.0.1:5173",
      },
    });
    expect(viteOriginInProd.status).toBe(403);

    const crossSiteFetch = await prodApp.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Origin: "http://127.0.0.1:3456",
        "Sec-Fetch-Site": "cross-site",
      },
    });
    expect(crossSiteFetch.status).toBe(403);

    const devApp = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      allowDevOrigins: true,
    });
    const viteOriginInDev = await devApp.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Origin: "http://127.0.0.1:5173",
      },
    });
    expect(viteOriginInDev.status).toBe(204);
  });

  it("exige X-Cierre-Client: web también en lecturas GET autenticadas (anti XS-Leaks)", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/protected", (c) => c.json({ userId: c.get("userId") }));

    const missingClientOnGet = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(missingClientOnGet.status).toBe(403);

    const validGet = await app.request("/api/_test/protected", {
      headers: authHeaders(),
    });
    expect(validGet.status).toBe(200);
    expect(validGet.headers.get("cache-control")).toContain("no-store");
  });

  it("rechaza rutas protegidas sin cookie o con cookie inválida (401 UNAUTHORIZED)", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/protected", (c) => c.json({ userId: c.get("userId") }));

    const withoutCookie = await app.request("/api/_test/protected", {
      headers: { Host: "127.0.0.1:3456" },
    });
    expect(withoutCookie.status).toBe(401);
    expect(ApiErrorSchema.parse(await withoutCookie.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const shortInvalid = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: "cierre_session=invalida",
      },
    });
    expect(shortInvalid.status).toBe(401);
    expect(ApiErrorSchema.parse(await shortInvalid.json()).code).toBe(
      "UNAUTHORIZED",
    );

    const sameLengthInvalid = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${"b".repeat(64)}`,
      },
    });
    expect(sameLengthInvalid.status).toBe(401);
    expect(ApiErrorSchema.parse(await sameLengthInvalid.json()).code).toBe(
      "UNAUTHORIZED",
    );
  });

  it("emite cookie HttpOnly SameSite=Strict con nonce de un solo uso, soporta recarga y revoca en logout", async () => {
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      bootstrapNonce: TEST_BOOTSTRAP_NONCE,
    });
    app.get("/api/_test/protected", (c) => c.json({ userId: c.get("userId") }));

    // Sin nonce -> 401
    const withoutNonce = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
      },
    });
    expect(withoutNonce.status).toBe(401);

    // Con nonce válido -> 204 + cookie
    const bootstrapRes = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "X-Cierre-Bootstrap-Nonce": TEST_BOOTSTRAP_NONCE,
      },
    });
    expect(bootstrapRes.status).toBe(204);
    const setCookie = bootstrapRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("cierre_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");

    // Reutilizar nonce sin cookie -> 401 (one-time)
    const replayNonce = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "X-Cierre-Bootstrap-Nonce": TEST_BOOTSTRAP_NONCE,
      },
    });
    expect(replayNonce.status).toBe(401);

    // Recarga F5 con la cookie activa -> 204 idempotente
    const cookiePair = setCookie.split(";")[0] ?? "";
    const reloadRes = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Cookie: cookiePair,
      },
    });
    expect(reloadRes.status).toBe(204);

    // Ruta protegida funciona con la cookie
    const protectedRes = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Cookie: cookiePair,
      },
    });
    expect(protectedRes.status).toBe(200);
    const body = (await protectedRes.json()) as { userId: string };
    expect(body.userId).toBe("local-user");

    // POST /api/auth/logout revoca la cookie inmediatamente
    const logoutRes = await app.request("/api/auth/logout", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Cookie: cookiePair,
      },
    });
    expect(logoutRes.status).toBe(204);
    expect(logoutRes.headers.get("set-cookie") ?? "").toContain("Max-Age=0");

    // La cookie revocada ya no sirve -> 401
    const afterLogoutRes = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Cookie: cookiePair,
      },
    });
    expect(afterLogoutRes.status).toBe(401);
  });

  it("rechaza payloads grandes sin autenticar con 401 antes de bodyLimit y autenticados con 413", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.post("/api/_test/upload", async (c) => {
      await c.req.text();
      return c.json({ ok: true });
    });

    const oversizedBody = "x".repeat(1024 * 1024 + 64);

    const unauthOversized = await app.request("/api/_test/upload", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "text/plain",
      },
      body: oversizedBody,
    });
    expect(unauthOversized.status).toBe(401);

    const authOversized = await app.request("/api/_test/upload", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "text/plain" }),
      body: oversizedBody,
    });
    expect(authOversized.status).toBe(413);
    const parsed = ApiErrorSchema.parse(await authOversized.json());
    expect(parsed.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("añade el atributo Secure a la cookie cierre_session cuando la petición llega por HTTPS en bootstrap y logout", async () => {
    const manager = createSessionManager({ sessionToken: TEST_SESSION_TOKEN });
    const authRoutes = createAuthRoutes(manager);

    const httpsRes = await authRoutes.request("https://127.0.0.1:3456/bootstrap", {
      method: "POST",
    });
    expect(httpsRes.status).toBe(204);
    expect(httpsRes.headers.get("set-cookie")).toContain("Secure");

    const httpRes = await authRoutes.request("http://127.0.0.1:3456/bootstrap", {
      method: "POST",
    });
    expect(httpRes.status).toBe(204);
    expect(httpRes.headers.get("set-cookie")).not.toContain("Secure");

    const httpsLogoutRes = await authRoutes.request("https://127.0.0.1:3456/logout", {
      method: "POST",
    });
    expect(httpsLogoutRes.status).toBe(204);
    expect(httpsLogoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(httpsLogoutRes.headers.get("set-cookie")).toContain("Secure");

    const httpLogoutRes = await authRoutes.request("http://127.0.0.1:3456/logout", {
      method: "POST",
    });
    expect(httpLogoutRes.status).toBe(204);
    expect(httpLogoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(httpLogoutRes.headers.get("set-cookie")).not.toContain("Secure");
  });

  it("expira el bootstrapNonce no consumido tras bootstrapNonceTtlMs (SEC-03)", async () => {
    let nowMs = 1_000_000;
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      bootstrapNonce: TEST_BOOTSTRAP_NONCE,
      session: {
        now: () => nowMs,
        bootstrapNonceTtlMs: 60_000,
      },
    });

    // Avanzar más allá del TTL sin consumir el nonce -> 401
    nowMs += 60_000;
    const expiredRes = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "X-Cierre-Bootstrap-Nonce": TEST_BOOTSTRAP_NONCE,
      },
    });
    expect(expiredRes.status).toBe(401);
    expect(ApiErrorSchema.parse(await expiredRes.json()).code).toBe(
      "UNAUTHORIZED",
    );
  });

  it("expira la sesión por inactividad (idle TTL) y por tiempo máximo absoluto (absolute TTL) (SEC-05)", async () => {
    let nowMs = 2_000_000;
    const app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      session: {
        now: () => nowMs,
        sessionIdleTtlMs: 10_000,
        sessionAbsoluteTtlMs: 25_000,
      },
    });
    app.get("/api/_test/protected", (c) => c.json({ ok: true }));

    // Actividad antes del idle TTL renueva la ventana deslizante
    nowMs += 8_000;
    expect(
      (await app.request("/api/_test/protected", { headers: authHeaders() }))
        .status,
    ).toBe(200);

    nowMs += 8_000; // total 16s (< 25s absoluto), 8s desde última actividad (< 10s idle)
    expect(
      (await app.request("/api/_test/protected", { headers: authHeaders() }))
        .status,
    ).toBe(200);

    // Superar el TTL absoluto (25s) expira aunque hubo actividad hace 9s (< 10s idle)
    nowMs += 9_000; // total 25s >= 25s absoluto
    expect(
      (await app.request("/api/_test/protected", { headers: authHeaders() }))
        .status,
    ).toBe(401);

    // Nueva instancia para verificar expiración pura por inactividad
    let idleNowMs = 3_000_000;
    const idleManager = createSessionManager({
      sessionToken: TEST_SESSION_TOKEN,
      now: () => idleNowMs,
      sessionIdleTtlMs: 5_000,
      sessionAbsoluteTtlMs: 60_000,
    });
    expect(idleManager.isValidSession(TEST_SESSION_TOKEN)).toBe(true);
    idleNowMs += 5_000;
    expect(idleManager.isValidSession(TEST_SESSION_TOKEN)).toBe(false);
  });

  it("SessionManager.rotate invalida la cookie anterior y emite un token nuevo de 64 chars (SEC-05)", () => {
    const manager = createSessionManager({ sessionToken: TEST_SESSION_TOKEN });
    expect(manager.rotate("invalido")).toBeNull();

    const rotated = manager.rotate(TEST_SESSION_TOKEN);
    expect(rotated).not.toBeNull();
    expect(rotated).not.toBe(TEST_SESSION_TOKEN);
    expect((rotated ?? "").length).toBeGreaterThanOrEqual(64);
    expect(manager.isValidSession(TEST_SESSION_TOKEN)).toBe(false);
    expect(manager.isValidSession(rotated ?? undefined)).toBe(true);
  });
});
