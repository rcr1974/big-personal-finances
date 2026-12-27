const MAX_STRING_SCAN_MULTIPLIER = 4;
const MIN_STRING_SCAN_LENGTH = 512;

function isUnsafeControlOrBidiCode(
  code: number,
  preserveNewlinesAndTabs: boolean,
): boolean {
  if (preserveNewlinesAndTabs && (code === 0x09 || code === 0x0a)) {
    return false;
  }
  if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
    return true;
  }
  return (
    code === 0x061c ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}

export function stripUnsafeControlAndBidiChars(
  raw: string,
  options?: {
    readonly preserveNewlinesAndTabs?: boolean;
    readonly maxScanLength?: number;
  },
): string {
  const preserveNewlinesAndTabs = options?.preserveNewlinesAndTabs ?? false;
  const limit =
    options?.maxScanLength !== undefined
      ? Math.min(raw.length, options.maxScanLength)
      : raw.length;
  let cleaned = "";
  for (let i = 0; i < limit; i += 1) {
    const code = raw.charCodeAt(i);
    if (!isUnsafeControlOrBidiCode(code, preserveNewlinesAndTabs)) {
      cleaned += raw[i] ?? "";
    }
  }
  return cleaned;
}

export function normalizeOptionalString(
  value: unknown,
  maxLength: number,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const cleaned = stripUnsafeControlAndBidiChars(value, {
    maxScanLength: Math.max(
      maxLength * MAX_STRING_SCAN_MULTIPLIER,
      MIN_STRING_SCAN_LENGTH,
    ),
  });
  const trimmed = cleaned.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}
