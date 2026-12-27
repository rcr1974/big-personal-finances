import { HTTPException } from "hono/http-exception";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { HealthResponseSchema } from "@/shared/contracts/health.contract";

describe("GET /api/health y error-handler", () => {
  it("responde 200 con status ok cumpliendo HealthResponseSchema", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const response = await app.request("/api/health", {
      headers: { Host: "127.0.0.1:3456" },
    });

    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    const parsed = HealthResponseSchema.parse(body);
    expect(parsed.app).toBe("cierre-personal-finances");
    expect(parsed.status).toBe("ok");
    expect(parsed.version.length).toBeGreaterThan(0);
  });

  it("traduce ZodError a 400 VALIDATION_ERROR cumpliendo ApiErrorSchema sin stack", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/zod-error", () => {
      z.object({ amount: z.number().int() }).parse({ amount: "invalido" });
      return new Response("ok");
    });

    const response = await app.request("/api/_test/zod-error", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(400);
    const rawText = await response.text();
    expect(rawText).not.toContain("stack");
    const parsed = ApiErrorSchema.parse(JSON.parse(rawText));
    expect(parsed.code).toBe("VALIDATION_ERROR");
  });

  it("traduce HTTPException controlada a su código HTTP y ApiErrorSchema sin stack", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/not-found", () => {
      throw new HTTPException(404, { message: "Recurso no encontrado" });
    });

    const response = await app.request("/api/_test/not-found", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(404);
    const rawText = await response.text();
    expect(rawText).not.toContain("stack");
    const parsed = ApiErrorSchema.parse(JSON.parse(rawText));
    expect(parsed.code).toBe("NOT_FOUND");
    expect(parsed.message).toBe("Recurso no encontrado");
  });

  it("oculta stack traces y mensajes crudos en errores inesperados (500 INTERNAL_ERROR)", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/boom", () => {
      throw new Error("SQLITE_CONSTRAINT: raw internal detail");
    });

    const response = await app.request("/api/_test/boom", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(500);
    const rawText = await response.text();
    expect(rawText).not.toContain("stack");
    expect(rawText).not.toContain("SQLITE_CONSTRAINT");
    const parsed = ApiErrorSchema.parse(JSON.parse(rawText));
    expect(parsed.code).toBe("INTERNAL_ERROR");
  });
});
