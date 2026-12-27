export const TEST_SESSION_TOKEN = "a".repeat(64);

export function authHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    Cookie: `cierre_session=${TEST_SESSION_TOKEN}`,
    "X-Cierre-Client": "web",
    Host: "127.0.0.1:3456",
    Origin: "http://127.0.0.1:3456",
    ...extra,
  };
}
