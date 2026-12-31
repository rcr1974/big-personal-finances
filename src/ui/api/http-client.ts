import type { ZodType } from "zod";
import { ApiErrorSchema } from "@/shared/contracts/common.contract";

const BOOTSTRAP_HASH_PREFIX = "#bootstrap=";
const BOOTSTRAP_NONCE_HEADER = "X-Cierre-Bootstrap-Nonce";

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
let pendingBootstrapNonce: string | null = null;
let hashChecked = false;

export function resetClientBootstrapStateForTests(): void {
  inFlightBootstrap = null;
  pendingBootstrapNonce = null;
  hashChecked = false;
}

function consumeBootstrapNonceFromLocation(): string | null {
  if (!hashChecked && typeof window !== "undefined") {
    hashChecked = true;
    const rawHash = window.location.hash;
    if (rawHash.startsWith(BOOTSTRAP_HASH_PREFIX)) {
      try {
        const candidate = decodeURIComponent(
          rawHash.slice(BOOTSTRAP_HASH_PREFIX.length),
        ).trim();
        if (candidate.length > 0) {
          pendingBootstrapNonce = candidate;
        }
      } catch {
        // Ignora nonces con percent-encoding malformado (URIError) sin abortar el bootstrap
        pendingBootstrapNonce = null;
      } finally {
        const cleanUrl = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, "", cleanUrl);
      }
    }
  }

  const nonce = pendingBootstrapNonce;
  pendingBootstrapNonce = null;
  return nonce;
}

export async function bootstrapSession(): Promise<void> {
  if (inFlightBootstrap !== null) {
    return inFlightBootstrap;
  }

  const nonce = consumeBootstrapNonceFromLocation();
  const headers: Record<string, string> = {
    "X-Cierre-Client": "web",
  };
  if (nonce !== null) {
    headers[BOOTSTRAP_NONCE_HEADER] = nonce;
  }

  inFlightBootstrap = (async () => {
    const response = await fetch("/api/auth/bootstrap", {
      method: "POST",
      credentials: "same-origin",
      headers,
    });

    if (!response.ok) {
      throw await parseApiError(response);
    }
  })().finally(() => {
    inFlightBootstrap = null;
  });

  return inFlightBootstrap;
}

export async function logoutSession(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "X-Cierre-Client": "web",
    },
  });

  if (!response.ok) {
    throw await parseApiError(response);
  }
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

function parseValidatedResponse<T>(
  schema: ZodType<T>,
  data: unknown,
  status: number,
): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiClientError(
      status,
      "INVALID_RESPONSE",
      "La respuesta del servidor local no tiene el formato esperado.",
    );
  }
  return parsed.data;
}

const SAFE_DOWNLOAD_FILENAME_REGEX = /^[A-Za-z0-9._-]+$/;

export interface DownloadBlobResult {
  readonly blob: Blob;
  readonly filename: string | null;
  readonly contentType: string | null;
}

function extractSafeFilenameFromContentDisposition(
  headerValue: string | null,
): string | null {
  if (headerValue === null) {
    return null;
  }

  const match = /filename="([^"]+)"/i.exec(headerValue);
  const candidate = match?.[1]?.trim() ?? "";
  if (
    candidate.length === 0 ||
    candidate.includes("..") ||
    !SAFE_DOWNLOAD_FILENAME_REGEX.test(candidate)
  ) {
    return null;
  }

  return candidate;
}

async function fetchWithSessionRetry(
  url: string,
  init?: RequestInit,
  hasRetried = false,
): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: buildHeaders(init),
  });

  if (response.status === 401 && !hasRetried) {
    await bootstrapSession();
    return fetchWithSessionRetry(url, init, true);
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  return response;
}

export async function apiFetch<T>(
  url: string,
  schema: ZodType<T>,
  init?: RequestInit,
  hasRetried = false,
): Promise<T> {
  const response = await fetchWithSessionRetry(url, init, hasRetried);

  if (response.status === 204) {
    return parseValidatedResponse(schema, undefined, response.status);
  }

  const data: unknown = await response.json();
  return parseValidatedResponse(schema, data, response.status);
}

export async function apiDownloadBlob(
  url: string,
  init?: RequestInit,
  hasRetried = false,
): Promise<DownloadBlobResult> {
  const response = await fetchWithSessionRetry(url, init, hasRetried);
  const blob = await response.blob();
  const filename = extractSafeFilenameFromContentDisposition(
    response.headers.get("Content-Disposition"),
  );
  const contentType = response.headers.get("Content-Type");

  return { blob, filename, contentType };
}
