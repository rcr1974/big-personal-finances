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
  CatalogOptionDtoSchema,
  DeleteCatalogOptionResponseSchema,
  ListCatalogOptionsResponseSchema,
  MAX_CATALOG_OPTIONS_PER_TYPE,
} from "@/shared/contracts/catalog-options.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

describe("Rutas HTTP CRUD /api/settings/catalog-options (Spec 22 S1)", () => {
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

  it("aplica guardrails OWASP (401 sin sesión, 403 CSRF, 400 por UUID/JSON inválido)", async () => {
    const unauthGet = await app.request("/api/settings/catalog-options");
    expect(unauthGet.status).toBe(401);

    const noCsrfPost = await app.request("/api/settings/catalog-options", {
      method: "POST",
      headers: {
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        catalogType: "vehicle_type",
        label: "Cripto",
      }),
    });
    expect(noCsrfPost.status).toBe(403);

    const badUuidPatch = await app.request(
      "/api/settings/catalog-options/not-a-uuid",
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ label: "Renombrado" }),
      },
    );
    expect(badUuidPatch.status).toBe(400);
    const badUuidBody = ApiErrorSchema.parse(await badUuidPatch.json());
    expect(badUuidBody.code).toBe("VALIDATION_ERROR");

    const missingId = "99999999-9999-4999-8999-999999999999";
    const notFoundPatch = await app.request(
      `/api/settings/catalog-options/${missingId}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ label: "Inexistente" }),
      },
    );
    expect(notFoundPatch.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundPatch.json()).code).toBe(
      "NOT_FOUND",
    );

    const notFoundDelete = await app.request(
      `/api/settings/catalog-options/${missingId}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(notFoundDelete.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundDelete.json()).code).toBe(
      "NOT_FOUND",
    );
  });

  it("siembra idempotentemente los 4 tipos de cuenta y 5 tipos de vehículo (incluyendo Cartera de fondos)", async () => {
    const res1 = await app.request("/api/settings/catalog-options", {
      headers: authHeaders(),
    });
    expect(res1.status).toBe(200);
    const body1 = ListCatalogOptionsResponseSchema.parse(await res1.json());

    expect(body1.accountTypes.map((item) => item.key)).toEqual([
      "checking",
      "savings",
      "cash",
      "broker_cash",
    ]);
    expect(body1.vehicleTypes.map((item) => item.key)).toEqual([
      "fund",
      "fund_portfolio",
      "etf",
      "stock",
      "pension_plan",
    ]);

    const cartera = body1.vehicleTypes.find(
      (item) => item.key === "fund_portfolio",
    );
    expect(cartera?.label).toBe("Cartera de fondos");
    expect(cartera?.shortLabel).toBe("Cartera");
    expect(cartera?.isSystem).toBe(true);
    expect(cartera?.isActive).toBe(true);

    // Segunda llamada idempotente devuelve exactamente los mismos IDs
    const res2 = await app.request("/api/settings/catalog-options", {
      headers: authHeaders(),
    });
    const body2 = ListCatalogOptionsResponseSchema.parse(await res2.json());
    expect(body2.vehicleTypes.map((item) => item.id)).toEqual(
      body1.vehicleTypes.map((item) => item.id),
    );
  });

  it("crea, renombra, reordena, oculta/reactiva y elimina opciones personalizadas sin uso", async () => {
    const createRes = await app.request("/api/settings/catalog-options", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        catalogType: "vehicle_type",
        label: "Criptomoneda",
        shortLabel: "Cripto",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = CatalogOptionDtoSchema.parse(await createRes.json());
    expect(created.key).toBe("criptomoneda");
    expect(created.isSystem).toBe(false);
    expect(created.isActive).toBe(true);
    expect(created.usageCount).toBe(0);
    expect(created.sortOrder).toBe(5);

    // Duplicado insensible a mayúsculas y tildes -> 409 CONFLICT
    const dupRes = await app.request("/api/settings/catalog-options", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        catalogType: "vehicle_type",
        label: "  críptomoneda ",
      }),
    });
    expect(dupRes.status).toBe(409);

    // Actualizar etiqueta, orden y ocultar
    const patchRes = await app.request(
      `/api/settings/catalog-options/${created.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          label: "Criptoactivos",
          shortLabel: "Cripto",
          sortOrder: 0,
          isActive: false,
        }),
      },
    );
    expect(patchRes.status).toBe(200);
    const updated = CatalogOptionDtoSchema.parse(await patchRes.json());
    expect(updated.label).toBe("Criptoactivos");
    expect(updated.key).toBe("criptomoneda");
    expect(updated.sortOrder).toBe(0);
    expect(updated.isActive).toBe(false);

    // Eliminar opción personalizada sin uso -> 200
    const deleteRes = await app.request(
      `/api/settings/catalog-options/${created.id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(deleteRes.status).toBe(200);
    expect(DeleteCatalogOptionResponseSchema.parse(await deleteRes.json())).toEqual({
      deleted: true,
    });
  });

  it("impide desactivar la última opción activa y prohíbe eliminar opciones del sistema", async () => {
    const listRes = await app.request("/api/settings/catalog-options", {
      headers: authHeaders(),
    });
    const { accountTypes } = ListCatalogOptionsResponseSchema.parse(
      await listRes.json(),
    );

    // No se puede eliminar físicamente una opción base del sistema
    const delSystemRes = await app.request(
      `/api/settings/catalog-options/${accountTypes[0]!.id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(delSystemRes.status).toBe(400);

    // Se pueden desactivar 3 de las 4 cuentas, pero nunca la 4ª (última activa)
    for (const option of accountTypes.slice(0, 3)) {
      const res = await app.request(
        `/api/settings/catalog-options/${option.id}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ isActive: false }),
        },
      );
      expect(res.status).toBe(200);
    }

    const lastActive = accountTypes[3]!;
    const blockRes = await app.request(
      `/api/settings/catalog-options/${lastActive.id}`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ isActive: false }),
      },
    );
    expect(blockRes.status).toBe(400);
    const errBody = ApiErrorSchema.parse(await blockRes.json());
    expect(errBody.code).toBe("VALIDATION_ERROR");
  });

  it("refleja usageCount real y rechaza borrar con 409 HISTORY_EXISTS si está en uso", async () => {
    // Crear cuenta checking y vehículo fund para comprobar usageCount
    const accRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Nómina",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2024-01",
      }),
    });
    expect(accRes.status).toBe(201);

    const listRes = await app.request("/api/settings/catalog-options", {
      headers: authHeaders(),
    });
    const listBody = ListCatalogOptionsResponseSchema.parse(
      await listRes.json(),
    );
    const checking = listBody.accountTypes.find((o) => o.key === "checking");
    expect(checking?.usageCount).toBe(1);

    // Crear opción personalizada y asociarla a una cuenta vía POST /api/accounts
    const customRes = await app.request("/api/settings/catalog-options", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        catalogType: "account_type",
        label: "Depósito",
      }),
    });
    const custom = CatalogOptionDtoSchema.parse(await customRes.json());

    const customAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Depósito 12m",
        institution: "Renault Bank",
        type: custom.key,
        initialBalanceCents: 500_000,
        startMonth: "2024-01",
      }),
    });
    expect(customAccRes.status).toBe(201);

    const delUsedRes = await app.request(
      `/api/settings/catalog-options/${custom.id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    expect(delUsedRes.status).toBe(409);
    const errBody = ApiErrorSchema.parse(await delUsedRes.json());
    expect(errBody.code).toBe("HISTORY_EXISTS");
  });

  it("aplica el límite máximo de 30 opciones por catálogo", async () => {
    const initialRes = await app.request("/api/settings/catalog-options", {
      headers: authHeaders(),
    });
    const { accountTypes } = ListCatalogOptionsResponseSchema.parse(
      await initialRes.json(),
    );

    const remainingSlots = MAX_CATALOG_OPTIONS_PER_TYPE - accountTypes.length;
    for (let index = 0; index < remainingSlots; index += 1) {
      const res = await app.request("/api/settings/catalog-options", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          catalogType: "account_type",
          label: `Tipo Extra ${index + 1}`,
        }),
      });
      expect(res.status).toBe(201);
    }

    const overflowRes = await app.request("/api/settings/catalog-options", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        catalogType: "account_type",
        label: "Tipo Desbordado",
      }),
    });
    expect(overflowRes.status).toBe(400);
  });
});
