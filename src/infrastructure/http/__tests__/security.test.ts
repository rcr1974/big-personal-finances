import { describe, expect, it } from "vitest";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("Seguridad OWASP y sesión local efímera", () => {
  it("añade cabeceras OWASP obligatorias en GET /api/health", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/health", {
      headers: { Host: "127.0.0.1:3456" },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("fonts.googleapis.com");
    expect(csp).toContain("fonts.gstatic.com");
  });

  it("bloquea DNS Rebinding rechazando Host externo con 403 FORBIDDEN", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/health", {
      headers: { Host: "evil.com" },
    });

    expect(response.status).toBe(403);
    const parsed = ApiErrorSchema.parse(await response.json());
    expect(parsed.code).toBe("FORBIDDEN");
  });

  it("bloquea mutaciones sin cabecera X-Cierre-Client: web con 403 FORBIDDEN", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: { Host: "127.0.0.1:3456" },
    });

    expect(response.status).toBe(403);
    const parsed = ApiErrorSchema.parse(await response.json());
    expect(parsed.code).toBe("FORBIDDEN");
  });

  it("bloquea mutaciones con Origin externo malicioso con 403 FORBIDDEN", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        Origin: "https://evil.com",
      },
    });

    expect(response.status).toBe(403);
    const parsed = ApiErrorSchema.parse(await response.json());
    expect(parsed.code).toBe("FORBIDDEN");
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

  it("emite cookie HttpOnly SameSite=Strict en POST /api/auth/bootstrap e inyecta userId local-user", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/protected", (c) => c.json({ userId: c.get("userId") }));

    const bootstrapRes = await app.request("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Origin: "http://127.0.0.1:5173",
        "X-Cierre-Client": "web",
      },
    });

    expect(bootstrapRes.status).toBe(204);
    const setCookie = bootstrapRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`cierre_session=${TEST_SESSION_TOKEN}`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");

    const cookiePair = setCookie.split(";")[0] ?? "";
    const protectedRes = await app.request("/api/_test/protected", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: cookiePair,
      },
    });

    expect(protectedRes.status).toBe(200);
    const body = (await protectedRes.json()) as { userId: string };
    expect(body.userId).toBe("local-user");
  });

  it("rechaza payloads mayores a 1 MB en /api/* con 413 PAYLOAD_TOO_LARGE", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.post("/api/_test/upload", async (c) => {
      await c.req.text();
      return c.json({ ok: true });
    });

    const oversizedBody = "x".repeat(1024 * 1024 + 64);
    const response = await app.request("/api/_test/upload", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "text/plain" }),
      body: oversizedBody,
    });

    expect(response.status).toBe(413);
    const parsed = ApiErrorSchema.parse(await response.json());
    expect(parsed.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
