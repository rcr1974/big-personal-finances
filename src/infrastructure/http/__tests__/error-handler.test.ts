import { describe, expect, it } from "vitest";
import {
  ConflictError,
  ExternalMarketDataError,
  HistoryExistsError,
  NotFoundError,
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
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
});
