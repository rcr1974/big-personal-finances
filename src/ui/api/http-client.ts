import type { ZodType } from "zod";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

let inFlightBootstrap: Promise<void> | null = null;

export async function bootstrapSession(): Promise<void> {
  if (inFlightBootstrap !== null) {
    return inFlightBootstrap;
  }

  inFlightBootstrap = (async () => {
    const response = await fetch("/api/auth/bootstrap", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "X-Cierre-Client": "web",
      },
    });

    if (!response.ok) {
      throw await parseApiError(response);
    }
  })().finally(() => {
    inFlightBootstrap = null;
  });

  return inFlightBootstrap;
}

async function parseApiError(response: Response): Promise<ApiClientError> {
  try {
    const body: unknown = await response.json();
    const parsed = ApiErrorSchema.safeParse(body);
    if (parsed.success) {
      return new ApiClientError(
        response.status,
        parsed.data.code,
        parsed.data.message,
        parsed.data.details,
      );
    }
  } catch {
    // Respuesta no JSON o cuerpo vacío
  }

  return new ApiClientError(
    response.status,
    "HTTP_ERROR",
    "No se pudo completar la operación con el servidor local.",
  );
}

function buildHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  headers.set("X-Cierre-Client", "web");
  if (typeof init?.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

export async function apiFetch<T>(
  url: string,
  schema: ZodType<T>,
  init?: RequestInit,
  hasRetried = false,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: buildHeaders(init),
  });

  if (response.status === 401 && !hasRetried) {
    await bootstrapSession();
    return apiFetch(url, schema, init, true);
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  if (response.status === 204) {
    return schema.parse(undefined);
  }

  const data: unknown = await response.json();
  return schema.parse(data);
}
