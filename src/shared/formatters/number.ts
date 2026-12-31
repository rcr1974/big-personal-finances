export function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function normalizeOptionalZero(value: number | null): number | null {
  return value === null ? null : normalizeZero(value);
}

export function groupDigitsWithDots(digits: string): string {
  const len = digits.length;
  if (len <= 3) {
    return digits;
  }
  const chunks: string[] = [];
  const firstGroupLen = len % 3 || 3;
  chunks.push(digits.slice(0, firstGroupLen));
  for (let i = firstGroupLen; i < len; i += 3) {
    chunks.push(digits.slice(i, i + 3));
  }
  return chunks.join(".");
}

export function formatIntegerWithDots(whole: number): string {
  if (!Number.isFinite(whole)) {
    return "0";
  }
  const truncated = Math.trunc(whole);
  if (truncated < 0) {
    return `-${groupDigitsWithDots(String(Math.abs(truncated)))}`;
  }
  return groupDigitsWithDots(String(truncated));
}
