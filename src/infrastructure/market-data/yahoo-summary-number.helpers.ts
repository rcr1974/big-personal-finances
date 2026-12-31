export interface HundredthsBounds {
  readonly min: number;
  readonly max: number;
  readonly strictlyPositive?: boolean | undefined;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

export function ratioToBoundedBps(
  raw: number | null | undefined,
  maxBps: number,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  const bps = normalizeZero(Math.round(raw * 10_000));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > maxBps) {
    return null;
  }
  return bps;
}

export function signedRatioToBoundedBps(
  raw: number | null | undefined,
  minBps: number,
  maxBps: number,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return null;
  }
  const bps = normalizeZero(Math.round(raw * 10_000));
  if (!Number.isSafeInteger(bps) || bps < minBps || bps > maxBps) {
    return null;
  }
  return bps;
}

export function percentPointsToBoundedBps(
  raw: number | null | undefined,
  minBps: number,
  maxBps: number,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return null;
  }
  const bps = normalizeZero(Math.round(raw * 100));
  if (!Number.isSafeInteger(bps) || bps < minBps || bps > maxBps) {
    return null;
  }
  return bps;
}

export function boundedRatioToHundredths(
  raw: number | null | undefined,
  bounds: HundredthsBounds,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return null;
  }
  if (bounds.strictlyPositive && raw <= 0) {
    return null;
  }
  const hundredths = normalizeZero(Math.round(raw * 100));
  if (
    !Number.isSafeInteger(hundredths) ||
    hundredths < bounds.min ||
    hundredths > bounds.max
  ) {
    return null;
  }
  if (bounds.strictlyPositive && hundredths <= 0) {
    return null;
  }
  return hundredths;
}

export function boundedInteger(
  raw: number | null | undefined,
  min: number,
  max: number,
): number | null {
  if (
    typeof raw !== "number" ||
    !Number.isFinite(raw) ||
    !Number.isInteger(raw)
  ) {
    return null;
  }
  const value = normalizeZero(raw);
  return value >= min && value <= max ? value : null;
}

export function nonNegativeRoundedInt(
  raw: number | null | undefined,
  max = Number.MAX_SAFE_INTEGER,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  const value = normalizeZero(Math.round(raw));
  return Number.isSafeInteger(value) && value >= 0 && value <= max
    ? value
    : null;
}

export function amountToBoundedMillions(
  raw: number | null | undefined,
  maxMillions: number,
): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return null;
  }
  const millions = normalizeZero(Math.round(raw / 1_000_000));
  if (
    !Number.isSafeInteger(millions) ||
    millions < 0 ||
    millions > maxMillions
  ) {
    return null;
  }
  return millions;
}
