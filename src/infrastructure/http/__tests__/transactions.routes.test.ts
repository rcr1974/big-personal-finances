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
import { AccountDtoSchema } from "@/shared/contracts/accounts.contract";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";
import {
  ListTransactionsResponseSchema,
  TransactionDtoSchema,
} from "@/shared/contracts/transactions.contract";
import {
  ListVehiclesResponseSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";

describe("Ruta HTTP POST /api/transactions (S07)", () => {
  let container: AppContainer;
  let clock: FakeClock;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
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

  it("exige sesión válida (401) y cabecera CSRF en POST /api/transactions (403)", async () => {
    const unauth = await app.request("/api/transactions", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        "X-Cierre-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);
    expect(ApiErrorSchema.parse(await unauth.json()).code).toBe("UNAUTHORIZED");

    const noCsrf = await app.request("/api/transactions", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3456",
        Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(noCsrf.status).toBe(403);
    expect(ApiErrorSchema.parse(await noCsrf.json()).code).toBe("FORBIDDEN");
  });

  it("POST /api/transactions registra transferencia (201) y Venta Total atómica (201) cumpliendo TransactionDtoSchema", async () => {
    const acc1Res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Corriente",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 200_000,
        startMonth: "2026-01",
      }),
    });
    const acc1 = AccountDtoSchema.parse(await acc1Res.json());

    const acc2Res = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Ahorro",
        institution: "MyInvestor",
        type: "savings",
        initialBalanceCents: 50_000,
        startMonth: "2026-01",
      }),
    });
    const acc2 = AccountDtoSchema.parse(await acc2Res.json());

    const vehRes = await app.request("/api/vehicles", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Vanguard MSCI World",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 500_000,
        startMonth: "2026-01",
        infoUnits: "50",
        infoUnitPriceCents: 10_000,
      }),
    });
    const veh = VehicleDtoSchema.parse(await vehRes.json());

    const transferRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-10",
        type: "transfer",
        sourceAccountId: acc1.id,
        targetAccountId: acc2.id,
        amountCents: 75_000,
        notes: "Traspaso a ahorro",
      }),
    });
    expect(transferRes.status).toBe(201);
    const transferDto = TransactionDtoSchema.parse(await transferRes.json());
    expect(transferDto.yearMonth).toBe("2026-11");
    expect(transferDto.sourceAccountName).toBe("Cuenta Corriente");
    expect(transferDto.targetAccountName).toBe("Cuenta Ahorro");

    const liquidationRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "sell",
        sourceVehicleId: veh.id,
        targetAccountId: acc2.id,
        amountCents: 500_000,
        isFullLiquidation: true,
      }),
    });
    expect(liquidationRes.status).toBe(201);
    const liquidationDto = TransactionDtoSchema.parse(
      await liquidationRes.json(),
    );
    expect(liquidationDto.isFullLiquidation).toBe(true);
    expect(liquidationDto.sourceVehicleName).toBe("Vanguard MSCI World");
    expect(liquidationDto.targetAccountName).toBe("Cuenta Ahorro");

    // Verificar estado final vía GET /api/vehicles?includeArchived=true
    const vehiclesRes = await app.request(
      "/api/vehicles?includeArchived=true",
      { headers: authHeaders() },
    );
    const vehiclesJson = ListVehiclesResponseSchema.parse(
      await vehiclesRes.json(),
    );
    const archivedVeh = vehiclesJson.vehicles.find((v) => v.id === veh.id);
    expect(archivedVeh?.archivedAt).toBe("2026-11-15T10:00:00.000Z");
    expect(archivedVeh?.currentValueCents).toBe(0);
  });

  it("devuelve 400 VALIDATION_ERROR sin stack trace en matriz inválida, importe <= 0 o fecha inexistente", async () => {
    const sameAccountRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "11111111-1111-4111-8111-111111111111",
        amountCents: 10_000,
      }),
    });
    expect(sameAccountRes.status).toBe(400);
    const raw = await sameAccountRes.text();
    expect(raw).not.toContain("stack");
    expect(ApiErrorSchema.parse(JSON.parse(raw)).code).toBe("VALIDATION_ERROR");

    const badDateRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-02-30",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "22222222-2222-4222-8222-222222222222",
        amountCents: 10_000,
      }),
    });
    expect(badDateRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await badDateRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );

    const zeroAmountRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: "11111111-1111-4111-8111-111111111111",
        targetAccountId: "22222222-2222-4222-8222-222222222222",
        amountCents: 0,
      }),
    });
    expect(zeroAmountRes.status).toBe(400);
    expect(ApiErrorSchema.parse(await zeroAmountRes.json()).code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("devuelve 404 NOT_FOUND en entidad ajena/inexistente y 409 CONFLICT en entidad archivada", async () => {
    const activeAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Activa",
        institution: "BBVA",
        type: "checking",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      }),
    });
    const activeAcc = AccountDtoSchema.parse(await activeAccRes.json());

    const otherUserAcc = await container.useCases.accounts.create.execute(
      "other-user",
      {
        name: "Cuenta Ajena",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 100_000,
        startMonth: "2026-01",
      },
    );

    const notFoundRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: activeAcc.id,
        targetAccountId: otherUserAcc.id,
        amountCents: 10_000,
      }),
    });
    expect(notFoundRes.status).toBe(404);
    expect(ApiErrorSchema.parse(await notFoundRes.json()).code).toBe(
      "NOT_FOUND",
    );

    const archivedAccRes = await app.request("/api/accounts", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Cuenta Archivada",
        institution: "ING",
        type: "savings",
        initialBalanceCents: 0,
        startMonth: "2026-01",
      }),
    });
    const archivedAcc = AccountDtoSchema.parse(await archivedAccRes.json());
    await app.request(`/api/accounts/${archivedAcc.id}/archive`, {
      method: "POST",
      headers: authHeaders(),
    });

    const conflictRes = await app.request("/api/transactions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        date: "2026-11-15",
        type: "transfer",
        sourceAccountId: activeAcc.id,
        targetAccountId: archivedAcc.id,
        amountCents: 10_000,
      }),
    });
    expect(conflictRes.status).toBe(409);
    expect(ApiErrorSchema.parse(await conflictRes.json()).code).toBe(
      "CONFLICT",
    );
  });

  describe("Rutas HTTP GET, PATCH y DELETE /api/transactions (S08)", () => {
    it("exige sesión en GET/PATCH/DELETE (401) y cabecera CSRF en PATCH/DELETE (403)", async () => {
      const dummyId = "11111111-1111-4111-8111-111111111111";

      const unauthGet = await app.request("/api/transactions", {
        method: "GET",
        headers: { Host: "127.0.0.1:3456" },
      });
      expect(unauthGet.status).toBe(401);

      const unauthPatch = await app.request(`/api/transactions/${dummyId}`, {
        method: "PATCH",
        headers: {
          Host: "127.0.0.1:3456",
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amountCents: 10_000 }),
      });
      expect(unauthPatch.status).toBe(401);

      const noCsrfPatch = await app.request(`/api/transactions/${dummyId}`, {
        method: "PATCH",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amountCents: 10_000 }),
      });
      expect(noCsrfPatch.status).toBe(403);

      const noCsrfDelete = await app.request(`/api/transactions/${dummyId}`, {
        method: "DELETE",
        headers: {
          Host: "127.0.0.1:3456",
          Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
        },
      });
      expect(noCsrfDelete.status).toBe(403);
    });

    it("GET /api/transactions devuelve 200 con filtros combinados, tolera params vacíos y devuelve 400 en filtros inválidos", async () => {
      const acc1 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Corriente",
              institution: "BBVA",
              type: "checking",
              initialBalanceCents: 300_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );
      const acc2 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Ahorro",
              institution: "MyInvestor",
              type: "savings",
              initialBalanceCents: 50_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );
      const veh = VehicleDtoSchema.parse(
        await (
          await app.request("/api/vehicles", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "MSCI World",
              type: "fund",
              institution: "MyInvestor",
              initialValueCents: 100_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );

      const tx1 = TransactionDtoSchema.parse(
        await (
          await app.request("/api/transactions", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              date: "2026-10-10",
              type: "transfer",
              sourceAccountId: acc1.id,
              targetAccountId: acc2.id,
              amountCents: 50_000,
            }),
          })
        ).json(),
      );
      const tx2 = TransactionDtoSchema.parse(
        await (
          await app.request("/api/transactions", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              date: "2026-11-12",
              type: "buy",
              sourceAccountId: acc2.id,
              targetVehicleId: veh.id,
              amountCents: 40_000,
            }),
          })
        ).json(),
      );

      // Listado general con query params vacíos
      const allRes = await app.request(
        "/api/transactions?fromDate=&toDate=&type=&accountId=&vehicleId=",
        { headers: authHeaders() },
      );
      expect(allRes.status).toBe(200);
      const allData = ListTransactionsResponseSchema.parse(await allRes.json());
      expect(allData.totalCount).toBe(2);
      expect(allData.transactions.map((t) => t.id)).toEqual([tx2.id, tx1.id]);

      // Filtro combinado
      const filteredRes = await app.request(
        `/api/transactions?fromDate=2026-11-01&type=buy&accountId=${acc2.id}&vehicleId=${veh.id}`,
        { headers: authHeaders() },
      );
      expect(filteredRes.status).toBe(200);
      const filtered = ListTransactionsResponseSchema.parse(
        await filteredRes.json(),
      );
      expect(filtered.totalCount).toBe(1);
      expect(filtered.transactions[0]?.id).toBe(tx2.id);
      expect(filtered.transactions[0]?.sourceAccountName).toBe("Ahorro");
      expect(filtered.transactions[0]?.targetVehicleName).toBe("MSCI World");

      // Filtro inválido -> 400 VALIDATION_ERROR sin stack trace
      const badQueryRes = await app.request(
        "/api/transactions?fromDate=2026-02-30",
        { headers: authHeaders() },
      );
      expect(badQueryRes.status).toBe(400);
      const badRaw = await badQueryRes.text();
      expect(badRaw).not.toContain("stack");
      expect(ApiErrorSchema.parse(JSON.parse(badRaw)).code).toBe(
        "VALIDATION_ERROR",
      );
    });

    it("PATCH /api/transactions/:id actualiza (200), valida errores (400) y respeta aislamiento (404)", async () => {
      const acc1 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Corriente",
              institution: "BBVA",
              type: "checking",
              initialBalanceCents: 200_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );
      const acc2 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Ahorro",
              institution: "MyInvestor",
              type: "savings",
              initialBalanceCents: 50_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );

      const created = TransactionDtoSchema.parse(
        await (
          await app.request("/api/transactions", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              date: "2026-10-20",
              type: "transfer",
              sourceAccountId: acc1.id,
              targetAccountId: acc2.id,
              amountCents: 60_000,
            }),
          })
        ).json(),
      );

      const patchRes = await app.request(`/api/transactions/${created.id}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          date: "2026-11-02",
          amountCents: 75_000,
          notes: "Ajustada",
        }),
      });
      expect(patchRes.status).toBe(200);
      const patched = TransactionDtoSchema.parse(await patchRes.json());
      expect(patched.date).toBe("2026-11-02");
      expect(patched.yearMonth).toBe("2026-11");
      expect(patched.amountCents).toBe(75_000);
      expect(patched.notes).toBe("Ajustada");

      // Payload vacío -> 400
      const emptyPatchRes = await app.request(
        `/api/transactions/${created.id}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({}),
        },
      );
      expect(emptyPatchRes.status).toBe(400);
      expect(ApiErrorSchema.parse(await emptyPatchRes.json()).code).toBe(
        "VALIDATION_ERROR",
      );

      // Matriz inválida -> 400
      const invalidMatrixRes = await app.request(
        `/api/transactions/${created.id}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ targetAccountId: acc1.id }),
        },
      );
      expect(invalidMatrixRes.status).toBe(400);
      expect(ApiErrorSchema.parse(await invalidMatrixRes.json()).code).toBe(
        "VALIDATION_ERROR",
      );

      // ID inexistente -> 404
      const notFoundRes = await app.request(
        "/api/transactions/99999999-9999-4999-8999-999999999999",
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ amountCents: 10_000 }),
        },
      );
      expect(notFoundRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await notFoundRes.json()).code).toBe(
        "NOT_FOUND",
      );

      // Reasignar a cuenta archivada -> 409 CONFLICT
      const archivedAcc = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Cuenta Cerrada",
              institution: "ING",
              type: "savings",
              initialBalanceCents: 0,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );
      await app.request(`/api/accounts/${archivedAcc.id}/archive`, {
        method: "POST",
        headers: authHeaders(),
      });

      const conflictPatchRes = await app.request(
        `/api/transactions/${created.id}`,
        {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ targetAccountId: archivedAcc.id }),
        },
      );
      expect(conflictPatchRes.status).toBe(409);
      expect(ApiErrorSchema.parse(await conflictPatchRes.json()).code).toBe(
        "CONFLICT",
      );
    });

    it("DELETE /api/transactions/:id elimina (204 sin cuerpo) y devuelve 404 si ya no existe o es de otro usuario", async () => {
      const acc1 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Corriente",
              institution: "BBVA",
              type: "checking",
              initialBalanceCents: 200_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );
      const acc2 = AccountDtoSchema.parse(
        await (
          await app.request("/api/accounts", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              name: "Ahorro",
              institution: "MyInvestor",
              type: "savings",
              initialBalanceCents: 50_000,
              startMonth: "2026-01",
            }),
          })
        ).json(),
      );

      const created = TransactionDtoSchema.parse(
        await (
          await app.request("/api/transactions", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              date: "2026-11-10",
              type: "transfer",
              sourceAccountId: acc1.id,
              targetAccountId: acc2.id,
              amountCents: 30_000,
            }),
          })
        ).json(),
      );

      const deleteRes = await app.request(`/api/transactions/${created.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      expect(deleteRes.status).toBe(204);
      expect(await deleteRes.text()).toBe("");

      // Verificar que desapareció del listado
      const listRes = await app.request("/api/transactions", {
        headers: authHeaders(),
      });
      expect(listRes.status).toBe(200);
      expect(
        ListTransactionsResponseSchema.parse(await listRes.json()).totalCount,
      ).toBe(0);

      // Segundo borrado -> 404
      const secondDeleteRes = await app.request(
        `/api/transactions/${created.id}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        },
      );
      expect(secondDeleteRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await secondDeleteRes.json()).code).toBe(
        "NOT_FOUND",
      );

      // Transacción de otro usuario -> 404
      const otherAcc1 = await container.useCases.accounts.create.execute(
        "other-user",
        {
          name: "Ajena 1",
          institution: "ING",
          type: "checking",
          initialBalanceCents: 100_000,
          startMonth: "2026-01",
        },
      );
      const otherAcc2 = await container.useCases.accounts.create.execute(
        "other-user",
        {
          name: "Ajena 2",
          institution: "ING",
          type: "savings",
          initialBalanceCents: 0,
          startMonth: "2026-01",
        },
      );
      const otherTx = await container.useCases.transactions.record.execute(
        "other-user",
        {
          date: "2026-11-10",
          type: "transfer",
          sourceAccountId: otherAcc1.id,
          targetAccountId: otherAcc2.id,
          amountCents: 10_000,
        },
      );

      const deleteOtherRes = await app.request(
        `/api/transactions/${otherTx.id}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        },
      );
      expect(deleteOtherRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await deleteOtherRes.json()).code).toBe(
        "NOT_FOUND",
      );
    });
  });
});
