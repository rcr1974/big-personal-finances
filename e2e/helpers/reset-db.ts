import type { APIRequestContext } from "@playwright/test";

const BASE_ORIGIN = "http://127.0.0.1:3457";

export async function resetAppState(request: APIRequestContext): Promise<void> {
  const bootstrapRes = await request.post("/api/auth/bootstrap", {
    headers: {
      Origin: BASE_ORIGIN,
      "X-Cierre-Client": "web",
    },
  });
  if (!bootstrapRes.ok()) {
    throw new Error(
      `Fallo al inicializar sesión E2E (${bootstrapRes.status()})`,
    );
  }

  const resetRes = await request.post("/api/settings/reset", {
    headers: {
      Origin: BASE_ORIGIN,
      "X-Cierre-Client": "web",
    },
    data: { confirmation: "BORRAR" },
  });
  if (!resetRes.ok()) {
    throw new Error(`Fallo al resetear BD E2E (${resetRes.status()})`);
  }
}
