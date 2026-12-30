import type { APIRequestContext, APIResponse } from "@playwright/test";

const BASE_ORIGIN = "http://127.0.0.1:3457";
const MAX_RATE_LIMIT_RETRIES = 2;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(response: APIResponse): number {
  const header = response.headers()["retry-after"];
  const seconds = header !== undefined ? Number.parseInt(header, 10) : NaN;
  const safeSeconds =
    Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) : 2;
  return safeSeconds * 1_000 + 250;
}

async function postWithRateLimitRetry(
  request: APIRequestContext,
  url: string,
  options: {
    readonly headers: Record<string, string>;
    readonly data?: Record<string, unknown>;
  },
): Promise<APIResponse> {
  for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
    const res = await request.post(url, options);
    if (res.status() !== 429 || attempt === MAX_RATE_LIMIT_RETRIES) {
      return res;
    }
    await delay(parseRetryAfterMs(res));
  }
  throw new Error(`Reintentos agotados para ${url}`);
}

export async function resetAppState(request: APIRequestContext): Promise<void> {
  const headers = {
    Origin: BASE_ORIGIN,
    "X-Cierre-Client": "web",
  };

  const bootstrapRes = await postWithRateLimitRetry(
    request,
    "/api/auth/bootstrap",
    { headers },
  );
  if (!bootstrapRes.ok()) {
    throw new Error(
      `Fallo al inicializar sesión E2E (${bootstrapRes.status()})`,
    );
  }

  const resetRes = await postWithRateLimitRetry(
    request,
    "/api/settings/reset",
    {
      headers,
      data: { confirmation: "BORRAR" },
    },
  );
  if (!resetRes.ok()) {
    throw new Error(`Fallo al resetear BD E2E (${resetRes.status()})`);
  }
}
