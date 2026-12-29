export function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function normalizeOptionalZero(value: number | null): number | null {
  return value === null ? null : normalizeZero(value);
}
