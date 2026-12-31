import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createAccountsRoutes } from "@/infrastructure/http/routes/accounts.routes";
import { createApp } from "@/infrastructure/http/server";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import type { AccountsUseCases } from "@/infrastructure/di/container";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("HTTP routes output DTO validation (SEC-01)", () => {
  it("devuelve 500 INTERNAL_ERROR y loguea error si un caso de uso produce un DTO de salida inválido", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenAccountsUseCases = {
      list: {
        execute: vi.fn().mockResolvedValue({
          accounts: [{ id: "not-a-uuid", balanceCents: "NaN" }],
        }),
      },
    } as unknown as AccountsUseCases;

    const app = createApp({ sessionToken: TEST_SESSION_TOKEN });
    app.route("/api/_test/accounts", createAccountsRoutes(brokenAccountsUseCases));

    const response = await app.request("/api/_test/accounts", {
      headers: authHeaders(),
    });

    expect(response.status).toBe(500);
    const rawText = await response.text();
    expect(rawText).not.toContain("balanceCents");
    expect(rawText).not.toContain("not-a-uuid");
    const body = ApiErrorSchema.parse(JSON.parse(rawText));
    expect(body).toEqual({
      code: "INTERNAL_ERROR",
      message: "Error interno del servidor.",
    });
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it("ningún módulo de rutas HTTP valida respuestas con c.json(...Schema.parse(...))", () => {
    const routesDir = path.resolve(
      process.cwd(),
      "src/infrastructure/http/routes",
    );
    const files = readdirSync(routesDir).filter((file) =>
      file.endsWith(".routes.ts"),
    );
    expect(files.length).toBeGreaterThanOrEqual(20);

    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(path.join(routesDir, file), "utf8");
      if (/c\.json\(\s*[\s\S]{0,120}\.parse\(/.test(content)) {
        offenders.push(file);
      }
      if (/ResponseSchema\.parse\(/.test(content)) {
        offenders.push(file);
      }
    }

    expect(offenders).toEqual([]);
  });
});
