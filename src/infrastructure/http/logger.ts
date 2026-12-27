const SENSITIVE_KEY_PARTS = [
  "cookie",
  "authorization",
  "token",
  "nonce",
  "password",
  "secret",
  "apikey",
  "api_key",
] as const;

const MAX_REDACT_DEPTH = 4;

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return SENSITIVE_KEY_PARTS.some((part) => normalized.includes(part));
}

function sanitizeLogString(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 10 || code === 13 || code === 9) {
      if (!result.endsWith(" ")) {
        result += " ";
      }
      continue;
    }
    if (code < 32 || code === 127) {
      continue;
    }
    result += value[i];
  }
  return result.trim();
}

function redactValue(value: unknown, depth: number): unknown {
  if (depth > MAX_REDACT_DEPTH) {
    return "[TRUNCATED]";
  }
  if (typeof value === "string") {
    return sanitizeLogString(value);
  }
  if (
    value === null ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === "object") {
    return redactRecord(value as Record<string, unknown>, depth + 1);
  }
  return undefined;
}

function redactRecord(
  record: Record<string, unknown>,
  depth: number,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (isSensitiveKey(key)) {
      output[key] = "[REDACTED]";
    } else {
      output[key] = redactValue(value, depth);
    }
  }
  return output;
}

export function redactLogMeta(
  meta: Record<string, unknown>,
): Record<string, unknown> {
  return redactRecord(meta, 0);
}

function emitLog(
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, unknown>,
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event: sanitizeLogString(event),
    ...(meta !== undefined ? { meta: redactLogMeta(meta) } : {}),
  };
  const line = `[cierre-api] ${JSON.stringify(entry)}`;
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const httpLogger = {
  info(event: string, meta?: Record<string, unknown>): void {
    emitLog("info", event, meta);
  },
  warn(event: string, meta?: Record<string, unknown>): void {
    emitLog("warn", event, meta);
  },
  error(event: string, meta?: Record<string, unknown>): void {
    emitLog("error", event, meta);
  },
};
