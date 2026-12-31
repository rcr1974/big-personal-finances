export const TEST_SESSION_TOKEN = "a".repeat(64);

export function authHeadersWithToken(
  sessionToken: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    Cookie: `cierre_session=${sessionToken}`,
    "X-Cierre-Client": "web",
    Host: "127.0.0.1:3456",
    Origin: "http://127.0.0.1:3456",
    ...extra,
  };
}

export function authHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  return authHeadersWithToken(TEST_SESSION_TOKEN, extra);
}

export function extractSessionToken(response: Response): string | undefined {
  const setCookie = response.headers.get("set-cookie");
  if (setCookie === null) {
    return undefined;
  }
  const match = /(?:^|,\s*)cierre_session=([^;]+)/.exec(setCookie);
  const value = match?.[1]?.trim();
  return value !== undefined && value.length > 0 ? value : undefined;
}
