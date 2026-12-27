import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  TEST_SESSION_TOKEN,
  authHeaders,
} from "@/infrastructure/http/__tests__/test-auth";
import { createApp } from "@/infrastructure/http/server";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  extractXlsxXmlEntries,
  hasValidZipSignature,
} from "@/infrastructure/reports/__tests__/xlsx-test-helpers";
import { AccountDtoSchema } from "@/shared/contracts/accounts.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import { VehicleDtoSchema } from "@/shared/contracts/vehicles.contract";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("Ruta HTTP GET /api/reports/ledger.xlsx (S56)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    app = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      container,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("aplica guardrails OWASP (401, 403, 400 sin stack, cabeceras seguras y 429 rate limit)", async () => {
    // 401 sin cookie de sesión
    const unauthRes = await app.request("/api/reports/ledger.xlsx", {
      headers: { Host: "127.0.0.1:3456", "X-Cierre-Client": "web" },
    });
    expect(unauthRes.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauthRes.json()).code).toBe(
      "UNAUTHORIZED",
    );

    // 403 sin cabecera X-Cierre-Client: web
    const noClientHeader = await app.request("/api/reports/ledger.xlsx", {
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
      },
    });
    expect(noClientHeader.status).toBe(403);
    expect(ApiErrorSchema.parse(await noClientHeader.json()).code).toBe(
      "FORBIDDEN",
    );

    // 403 con Host inválido (anti DNS Rebinding)
    const badHost = await app.request("/api/reports/ledger.xlsx", {
      headers: authHeaders({ Host: "evil.example:3456" }),
    });
    expect(badHost.status).toBe(403);

    // 400 sin stack trace por mes futuro o formato inválido
    for (const url of [
      "/api/reports/ledger.xlsx?asOfMonth=2026-07",
      "/api/reports/ledger.xlsx?asOfMonth=2026-13",
      "/api/reports/ledger.xlsx?asOfMonth=invalid",
    ]) {
      const badRes = await app.request(url, { headers: authHeaders() });
      expect(badRes.status).toBe(400);
      const raw = await badRes.text();
      expect(raw).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe(
        "VALIDATION_ERROR",
      );
    }

    // Cabeceras seguras y rate limit bucket "reports"
    const limitedApp = createApp({
      sessionToken: TEST_SESSION_TOKEN,
      container,
      rateLimit: {
        overrides: {
          reports: { maxRequests: 1, windowMs: 60_000 },
        },
      },
    });

    const okRes = await limitedApp.request("/api/reports/ledger.xlsx", {
      headers: authHeaders(),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toBe(XLSX_MIME);
    expect(okRes.headers.get("content-disposition")).toBe(
      'attachment; filename="fintrack-libro-contable-2026-06.xlsx"',
    );
    expect(okRes.headers.get("cache-control")).toContain("no-store");
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");

    const throttled = await limitedApp.request("/api/reports/ledger.xlsx", {
      headers: authHeaders(),
    });
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).not.toBeNull();
    expect(ApiErrorSchema.parse(await throttled.json()).code).toBe(
      "TOO_MANY_REQUESTS",
    );
  });

  it("genera un XLSX real de 8 pestañas con aislamiento estricto de userId y defensa Formula Injection end-to-end", async () => {
    // Datos de otro usuario (NUNCA deben aparecer en el XLSX)
    await container.useCases.accounts.create.execute("other-user", {
      name: "Cuenta Ajena Secreta",
      institution: "Santander Privado",
      type: "checking",
      initialBalanceCents: 99_000_000,
      startMonth: "2026-01",
    });

    // Cuenta local con payload de Formula Injection en el nombre
    const formulaAccountRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: '=HYPERLINK("http://evil.example","Click")',
        institution: "ING",
        type: "checking",
        initialBalanceCents: 1_500_000,
        startMonth: "2026-01",
        bucketKey: "safety_liquidity",
        kidRiskLevel: 1,
      }),
    });
    expect(formulaAccountRes.status).toBe(201);
    const formulaAccount = AccountDtoSchema.parse(
      await formulaAccountRes.json(),
    );

    // Cuenta temporal que se vacía y archiva
    const tempAccountRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Cerrada",
        institution: "Openbank",
        type: "savings",
        initialBalanceCents: 300_000,
        startMonth: "2026-01",
      }),
    });
    expect(tempAccountRes.status).toBe(201);
    const tempAccount = AccountDtoSchema.parse(await tempAccountRes.json());

    // Vehículo activo
    const vehicleRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard Global",
        isinOrTicker: "IE00B03HD191",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 2_000_000,
        startMonth: "2026-01",
        bucketKey: "liquid_growth",
        kidRiskLevel: 4,
      }),
    });
    expect(vehicleRes.status).toBe(201);
    const vehicle = VehicleDtoSchema.parse(await vehicleRes.json());

    // Transferencia con payload de fórmula en notas + archivado de cuenta temporal
    const transferRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-04-12",
        type: "transfer",
        sourceAccountId: tempAccount.id,
        targetAccountId: formulaAccount.id,
        amountCents: 300_000,
        notes: "+CMD|' /C calc'!A0",
      }),
    });
    expect(transferRes.status).toBe(201);

    const archiveRes = await app.request(
      `/api/accounts/${tempAccount.id}/archive`,
      {
        method: "POST",
        headers: authHeaders(),
      },
    );
    expect(archiveRes.status).toBe(200);

    // Valoración, flujo mensual y objetivo
    const valRes = await app.request(`/api/valuations/${vehicle.id}/2026-05`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ totalValueCents: 2_350_000 }),
    });
    expect(valRes.status).toBe(200);

    const flowRes = await app.request(
      `/api/monthly-flows/${formulaAccount.id}/2026-05`,
      {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          incomeCents: 320_000,
          expenseCents: 120_000,
          adjustmentCents: -5_000,
        }),
      },
    );
    expect(flowRes.status).toBe(200);

    const goalRes = await app.request("/api/goals", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        year: 2026,
        name: "Ahorro 2026",
        type: "annual_savings",
        scope: "global",
        targetCents: 1_000_000,
      }),
    });
    expect(goalRes.status).toBe(201);

    // Descargar libro Excel al corte 2026-05
    const res = await app.request("/api/reports/ledger.xlsx?asOfMonth=2026-05", {
      headers: authHeaders(),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(XLSX_MIME);
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="fintrack-libro-contable-2026-05.xlsx"',
    );
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(hasValidZipSignature(bytes)).toBe(true);

    const entries = extractXlsxXmlEntries(bytes);
    const workbookXml = entries.get("xl/workbook.xml") ?? "";
    for (const sheetName of [
      "Resumen",
      "Cuentas",
      "Flujo mensual",
      "Vehículos",
      "Valoraciones",
      "Transacciones",
      "Objetivos",
      "Cubos y rebalanceo",
    ]) {
      expect(workbookXml).toContain(`name="${sheetName}"`);
    }

    const combinedXml = Array.from(entries.values()).join("\n");

    // Aislamiento estricto por userId
    expect(combinedXml).not.toContain("Cuenta Ajena Secreta");
    expect(combinedXml).not.toContain("Santander Privado");

    // Defensa OWASP Formula Injection: payloads neutralizados con comilla simple y cero etiquetas <f>
    expect(combinedXml).toContain("'=HYPERLINK(");
    expect(combinedXml).toContain("'+CMD|");
    for (const [entryName, xml] of entries.entries()) {
      if (entryName.startsWith("xl/worksheets/sheet")) {
        expect(xml).not.toContain("<f>");
        expect(xml).not.toContain("<f ");
      }
    }

    // Números negativos (ajuste -50,00 €) escritos como número nativo sin corromper
    const sheet3Xml = entries.get("xl/worksheets/sheet3.xml") ?? "";
    expect(sheet3Xml).toContain("<v>-50</v>");
  });
});
