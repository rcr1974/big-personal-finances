import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OutputDtoValidationError } from "@/application/helpers/parse-output-dto";
import {
  ConflictError,
  ExternalMarketDataError,
  HistoryExistsError,
  NotFoundError,
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { createApiErrorPayload } from "@/infrastructure/http/error-handler";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import { redactLogMeta } from "@/infrastructure/http/logger";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { PersistenceCorruptionError } from "@/infrastructure/persistence/drizzle/mappers/persisted-json";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("errorHandler — mapeo DomainError a HTTP", () => {
  it("mapea ValidationError a HTTP 400 VALIDATION_ERROR con details opcionales", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/validation", () => {
      throw new ValidationError("Importe inválido.", { field: "amountCents" });
    });

    const response = await app.request("/api/_test/validation", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(400);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body).toEqual({
      code: "VALIDATION_ERROR",
      message: "Importe inválido.",
      details: { field: "amountCents" },
    });
  });

  it("mapea NotFoundError a HTTP 404 NOT_FOUND", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/not-found", () => {
      throw new NotFoundError("Cuenta no encontrada.");
    });

    const response = await app.request("/api/_test/not-found", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(404);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body).toEqual({
      code: "NOT_FOUND",
      message: "Cuenta no encontrada.",
    });
  });

  it("mapea ZeroBalanceRequiredError a HTTP 409 ZERO_BALANCE_REQUIRED", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/zero-balance", () => {
      throw new ZeroBalanceRequiredError(
        "La cuenta debe tener saldo 0,00 € para archivarse.",
        { balanceCents: 12_500 },
      );
    });

    const response = await app.request("/api/_test/zero-balance", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(409);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body).toEqual({
      code: "ZERO_BALANCE_REQUIRED",
      message: "La cuenta debe tener saldo 0,00 € para archivarse.",
      details: { balanceCents: 12_500 },
    });
  });

  it("mapea HistoryExistsError a HTTP 409 HISTORY_EXISTS", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/history-exists", () => {
      throw new HistoryExistsError(
        "No se puede eliminar una entidad con historial.",
      );
    });

    const response = await app.request("/api/_test/history-exists", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(409);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body).toEqual({
      code: "HISTORY_EXISTS",
      message: "No se puede eliminar una entidad con historial.",
    });
  });

  it("mapea ConflictError a HTTP 409 CONFLICT", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/conflict", () => {
      throw new ConflictError("Ya existe un registro duplicado.");
    });

    const response = await app.request("/api/_test/conflict", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(409);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body).toEqual({
      code: "CONFLICT",
      message: "Ya existe un registro duplicado.",
    });
  });

  it("mapea ExternalMarketDataError a HTTP 404, 429, 502 y 504 cumpliendo ApiErrorSchema sin filtrar stack", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    const cases = [
      {
        path: "/api/_test/market-404",
        code: "MARKET_DATA_NOT_FOUND" as const,
        message: "No se ha encontrado el ticker indicado en Yahoo Finance.",
        status: 404 as const,
      },
      {
        path: "/api/_test/market-429",
        code: "MARKET_DATA_RATE_LIMITED" as const,
        message:
          "Yahoo Finance ha limitado temporalmente las consultas. Espera unos minutos antes de reintentar.",
        status: 429 as const,
      },
      {
        path: "/api/_test/market-502",
        code: "MARKET_DATA_UNAVAILABLE" as const,
        message:
          "No se ha podido obtener la serie histórica desde Yahoo Finance en este momento.",
        status: 502 as const,
      },
      {
        path: "/api/_test/market-504",
        code: "MARKET_DATA_TIMEOUT" as const,
        message:
          "Yahoo Finance no respondió a tiempo. Inténtalo de nuevo en unos segundos.",
        status: 504 as const,
      },
    ];

    for (const item of cases) {
      app.get(item.path, () => {
        throw new ExternalMarketDataError(item.code, item.message, item.status, {
          symbol: "VWCE.DE",
        });
      });
    }

    for (const item of cases) {
      const response = await app.request(item.path, {
        headers: authHeaders(),
      });
      expect(response.status).toBe(item.status);
      const rawText = await response.text();
      expect(rawText).not.toContain("error-handler.test.ts");
      expect(rawText).not.toContain("stack");
      const body = ApiErrorSchema.parse(JSON.parse(rawText));
      expect(body).toEqual({
        code: item.code,
        message: item.message,
        details: { symbol: "VWCE.DE" },
      });
    }
  });

  it("mapea errores no controlados a HTTP 500 INTERNAL_ERROR sin exponer detalles internos ni stack", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/unexpected", () => {
      throw new Error("SQLITE_CONSTRAINT: raw internal detail");
    });

    const response = await app.request("/api/_test/unexpected", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(500);
    const rawText = await response.text();
    expect(rawText).not.toContain("SQLITE_CONSTRAINT");
    expect(rawText).not.toContain("error-handler.test.ts");
    const body = ApiErrorSchema.parse(JSON.parse(rawText));
    expect(body).toEqual({
      code: "INTERNAL_ERROR",
      message: "Error interno del servidor.",
    });
  });

  it("sanitiza mensajes de HTTPException 4xx, aplica fallback seguro en createApiErrorPayload y devuelve 500 en sendValidatedJson", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    const fallback = createApiErrorPayload("", "");
    expect(fallback).toEqual({
      code: "INTERNAL_ERROR",
      message: "Error interno del servidor.",
    });

    const redacted = redactLogMeta({
      cookie: "cierre_session=secret",
      authorization: "Bearer xyz",
      "X-Cierre-Bootstrap-Nonce": "nonce123",
      nested: { sessionToken: "tok", path: "/api/test\r\ninjected" },
    });
    expect(redacted.cookie).toBe("[REDACTED]");
    expect(redacted.authorization).toBe("[REDACTED]");
    expect(redacted["X-Cierre-Bootstrap-Nonce"]).toBe("[REDACTED]");
    expect(redacted.nested).toEqual({
      sessionToken: "[REDACTED]",
      path: "/api/test injected",
    });

    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/http-400", () => {
      throw new HTTPException(400, {
        message: "raw internal parser trace detail",
      });
    });
    app.get("/api/_test/broken-dto", (c) =>
      sendValidatedJson(c, z.object({ id: z.string().uuid() }), { id: 123 }),
    );

    const http400Res = await app.request("/api/_test/http-400", {
      headers: authHeaders(),
    });
    expect(http400Res.status).toBe(400);
    const http400Body = ApiErrorSchema.parse(await http400Res.json());
    expect(http400Body.message).not.toContain("raw internal parser");

    const brokenDtoRes = await app.request("/api/_test/broken-dto", {
      headers: authHeaders(),
    });
    expect(brokenDtoRes.status).toBe(500);
    const brokenDtoBody = ApiErrorSchema.parse(await brokenDtoRes.json());
    expect(brokenDtoBody.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it("maneja rutas Zod con nombres de Object.prototype (toString, constructor, __proto__) sin lanzar TypeError", async () => {
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/zod-proto", (c) => {
      const schema = z.record(z.string(), z.number());
      const payload = JSON.parse(
        '{"toString":"bad","constructor":"bad","__proto__":"bad"}',
      ) as unknown;
      schema.parse(payload);
      return c.json({ ok: true });
    });

    const response = await app.request("/api/_test/zod-proto", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(400);
    const body = ApiErrorSchema.parse(await response.json());
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("redactLogMeta sanitiza saltos CRLF y soporta claves de Object.prototype sin contaminación", () => {
    const rawMeta = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":"ok\\r\\ninjected","toString":"val\\nline2"}',
    ) as Record<string, unknown>;
    const redacted = redactLogMeta(rawMeta);
    expect(redacted.constructor).toBe("ok injected");
    expect(redacted.toString).toBe("val line2");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("mapea OutputDtoValidationError y PersistenceCorruptionError a HTTP 500 INTERNAL_ERROR sin filtrar campos internos", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });
    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.get("/api/_test/output-dto-error", () => {
      throw new OutputDtoValidationError(3);
    });
    app.get("/api/_test/persistence-corruption", () => {
      throw new PersistenceCorruptionError();
    });

    const outputRes = await app.request("/api/_test/output-dto-error", {
      headers: authHeaders(),
    });
    expect(outputRes.status).toBe(500);
    const outputBody = ApiErrorSchema.parse(await outputRes.json());
    expect(outputBody).toEqual({
      code: "INTERNAL_ERROR",
      message: "Error interno del servidor.",
    });

    const persistenceRes = await app.request(
      "/api/_test/persistence-corruption",
      {
        headers: authHeaders(),
      },
    );
    expect(persistenceRes.status).toBe(500);
    const persistenceBody = ApiErrorSchema.parse(await persistenceRes.json());
    expect(persistenceBody).toEqual({
      code: "INTERNAL_ERROR",
      message: "Error interno del servidor.",
    });

    expect(errorSpy).toHaveBeenCalledTimes(2);
    errorSpy.mockRestore();
  });
});
