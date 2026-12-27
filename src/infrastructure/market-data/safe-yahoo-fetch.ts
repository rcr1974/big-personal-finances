import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import { httpLogger } from "@/infrastructure/http/logger";

export const MAX_YAHOO_REDIRECTS = 3;
export const MAX_YAHOO_RESPONSE_BYTES = 5 * 1024 * 1024;

const ALLOWED_EXACT_YAHOO_HOSTS = new Set<string>([
  "finance.yahoo.com",
  "fc.yahoo.com",
  "consent.yahoo.com",
  "guce.yahoo.com",
]);

const REDIRECT_STATUSES = new Set<number>([301, 302, 303, 307, 308]);

export interface SafeYahooFetchOptions {
  readonly baseFetch?: typeof fetch;
  readonly maxRedirects?: number;
  readonly maxResponseBytes?: number;
}

function createBlockedYahooError(reason: string): ExternalMarketDataError {
  httpLogger.warn("yahoo_fetch_blocked", { reason });
  return new ExternalMarketDataError(
    "MARKET_DATA_UNAVAILABLE",
    "La respuesta de Yahoo Finance no cumple las políticas de seguridad de red.",
    502,
  );
}

function extractRawUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function isAllowedYahooHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    ALLOWED_EXACT_YAHOO_HOSTS.has(normalized) ||
    normalized.endsWith(".finance.yahoo.com")
  );
}

export function assertAllowedYahooUrl(input: RequestInfo | URL): URL {
  const rawUrl = extractRawUrl(input);
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw createBlockedYahooError("invalid_url");
  }

  if (parsed.protocol !== "https:") {
    throw createBlockedYahooError("disallowed_protocol");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw createBlockedYahooError("url_credentials_not_allowed");
  }
  if (parsed.port !== "" && parsed.port !== "443") {
    throw createBlockedYahooError("disallowed_port");
  }
  if (!isAllowedYahooHostname(parsed.hostname)) {
    throw createBlockedYahooError("disallowed_host");
  }

  return parsed;
}

async function applyResponseSizeLimit(
  response: Response,
  maxResponseBytes: number,
): Promise<Response> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const parsedLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(parsedLength) && parsedLength > maxResponseBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw createBlockedYahooError("response_content_length_exceeded");
    }
  }

  if (response.body === null) {
    return response;
  }

  const reader = response.body.getReader();
  let bytesRead = 0;

  const boundedStream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await reader.read();
      if (chunk.done) {
        controller.close();
        return;
      }
      bytesRead += chunk.value.byteLength;
      if (bytesRead > maxResponseBytes) {
        await reader.cancel().catch(() => undefined);
        controller.error(createBlockedYahooError("response_stream_size_exceeded"));
        return;
      }
      controller.enqueue(chunk.value);
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => undefined);
    },
  });

  return new Response(boundedStream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

function buildNextRedirectInit(
  init: RequestInit | undefined,
  status: number,
): RequestInit {
  const nextInit: RequestInit = { ...init, redirect: "manual" };
  const currentMethod = (init?.method ?? "GET").toUpperCase();
  if (
    status === 303 ||
    ((status === 301 || status === 302) && currentMethod === "POST")
  ) {
    nextInit.method = "GET";
    delete nextInit.body;
  }
  return nextInit;
}

export function createSafeYahooFetch(
  options: SafeYahooFetchOptions = {},
): typeof fetch {
  const baseFetch = options.baseFetch ?? globalThis.fetch;
  const maxRedirects = options.maxRedirects ?? MAX_YAHOO_REDIRECTS;
  const maxResponseBytes =
    options.maxResponseBytes ?? MAX_YAHOO_RESPONSE_BYTES;

  return async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const callerWantsManual = init?.redirect === "manual";
    let currentUrl = assertAllowedYahooUrl(input);
    let currentInit: RequestInit = { ...init, redirect: "manual" };

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      const response = await baseFetch(currentUrl.href, currentInit);
      const isRedirect = REDIRECT_STATUSES.has(response.status);
      const locationHeader = response.headers.get("location");

      if (!isRedirect || locationHeader === null) {
        return applyResponseSizeLimit(response, maxResponseBytes);
      }

      let nextUrl: URL;
      try {
        nextUrl = assertAllowedYahooUrl(new URL(locationHeader, currentUrl));
      } catch (error) {
        await response.body?.cancel().catch(() => undefined);
        throw error;
      }

      if (callerWantsManual) {
        return applyResponseSizeLimit(response, maxResponseBytes);
      }

      await response.body?.cancel().catch(() => undefined);
      if (hop === maxRedirects) {
        throw createBlockedYahooError("too_many_redirects");
      }

      currentUrl = nextUrl;
      currentInit = buildNextRedirectInit(currentInit, response.status);
    }

    throw createBlockedYahooError("too_many_redirects");
  };
}

export const safeYahooFetch = createSafeYahooFetch();
