import {
  DEFAULT_STRESS_SHOCK_BPS,
  STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  STRESS_CRISIS_DRAWDOWN_MIN_BPS,
  STRESS_MIN_COMMON_MONTHS,
  STRESS_MIN_DOWN_MONTHS,
  STRESS_MIN_RSQUARED_BPS,
  type StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, normalizeZero } from "@/shared/formatters";

export const STRESS_DRAWER_MIN_COMMON_MONTHS = STRESS_MIN_COMMON_MONTHS;
export const STRESS_DRAWER_MIN_DOWN_MONTHS = STRESS_MIN_DOWN_MONTHS;
export const STRESS_DRAWER_MIN_RSQUARED_BPS = STRESS_MIN_RSQUARED_BPS;
const REFERENCE_EQUITY_SHOCK_BPS = BigInt(DEFAULT_STRESS_SHOCK_BPS);
const MAX_INPUT_LENGTH = 32;

export const PROXY_PREVIEW_EPISODES = [
  { id: "gfc_2007_2009", label: "2008" },
  { id: "correction_2018", label: "2018" },
  { id: "covid_2020", label: "2020" },
  { id: "inflation_rates_2022", label: "2022" },
] as const;

export interface StressPercentBounds {
  readonly min: number;
  readonly max: number;
}

function roundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (numerator === 0n) {
    return 0n;
  }
  const isNegative = (numerator < 0n) !== (denominator < 0n);
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;
  const roundedAbs = (absNum * 2n + absDen) / (2n * absDen);
  return isNegative ? -roundedAbs : roundedAbs;
}

function parseUnsignedPercentBody(
  body: string,
): { readonly integerDigits: string; readonly fractionDigits: string } | null {
  if (body.length === 0) {
    return null;
  }
  const commaCount = (body.match(/,/g) ?? []).length;
  const dotCount = (body.match(/\./g) ?? []).length;
  if (commaCount + dotCount > 1) {
    return null;
  }
  const separator = commaCount === 1 ? "," : dotCount === 1 ? "." : null;
  if (separator === null) {
    return /^\d+$/.test(body)
      ? { integerDigits: body, fractionDigits: "" }
      : null;
  }
  const [integerPart = "", fractionPart = ""] = body.split(separator);
  if (!/^\d+$/.test(integerPart) || !/^\d+$/.test(fractionPart)) {
    return null;
  }
  return { integerDigits: integerPart, fractionDigits: fractionPart };
}

function stripPercentAndSign(
  raw: string,
): { readonly sign: bigint; readonly unsignedBody: string } | null {
  if (raw.length > MAX_INPUT_LENGTH) {
    return null;
  }
  const normalized = raw.trim().replaceAll("\u2212", "-");
  if (normalized.length === 0) {
    return null;
  }
  let body = normalized.endsWith("%")
    ? normalized.slice(0, -1).trim()
    : normalized;
  if (body.length === 0 || body.includes("%")) {
    return null;
  }
  let sign = 1n;
  if (body.startsWith("+") || body.startsWith("-")) {
    sign = body.startsWith("-") ? -1n : 1n;
    body = body.slice(1).trim();
  }
  if (body.startsWith("+") || body.startsWith("-")) {
    return null;
  }
  return { sign, unsignedBody: body };
}

function computeRoundedAbsBps(parts: {
  readonly integerDigits: string;
  readonly fractionDigits: string;
}): bigint {
  const firstTwoDecimals = parts.fractionDigits.padEnd(2, "0").slice(0, 2);
  const thirdDecimal = parts.fractionDigits[2];
  let absBps = BigInt(parts.integerDigits) * 100n + BigInt(firstTwoDecimals);
  if (thirdDecimal !== undefined && Number(thirdDecimal) >= 5) {
    absBps += 1n;
  }
  return absBps;
}

/**
 * Parsea un porcentaje en formato español/estándar a puntos básicos enteros (bps)
 * usando aritmética entera BigInt (admite rangos amplios como -200%..+300%).
 */
export function parseStressPercentToBps(
  raw: string,
  bounds?: StressPercentBounds,
): number | null {
  const stripped = stripPercentAndSign(raw);
  if (stripped === null) {
    return null;
  }
  const parts = parseUnsignedPercentBody(stripped.unsignedBody);
  if (parts === null || parts.integerDigits.length > 5) {
    return null;
  }
  const absBps = computeRoundedAbsBps(parts);
  const result = normalizeZero(
    Number(absBps === 0n ? 0n : stripped.sign * absBps),
  );
  if (
    bounds !== undefined &&
    (result < bounds.min || result > bounds.max)
  ) {
    return null;
  }
  return result;
}

export function formatBpsForModalInput(
  bps: number | null,
  options?: { readonly showSign?: boolean; readonly decimals?: number },
): string {
  if (bps === null) {
    return "";
  }
  const decimals = options?.decimals ?? (bps % 100 === 0 ? 0 : 1);
  return formatBpsToPercent(bps, {
    showSign: options?.showSign ?? false,
    decimals,
  }).replace(/%$/, "");
}

export function computeLiveSensitivityPreviewBps(
  sensitivityBps: number,
): number {
  const rawShock = Number(
    roundHalfAwayFromZero(
      REFERENCE_EQUITY_SHOCK_BPS * BigInt(sensitivityBps),
      10000n,
    ),
  );
  return Math.max(
    STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    Math.min(STRESS_CRISIS_DRAWDOWN_MAX_BPS, rawShock),
  );
}

export function formatLiveSensitivityPreviewText(
  sensitivityBps: number | null,
): string {
  if (sensitivityBps === null) {
    return "Introduce un % entre -200% y +300% (ej. 50)";
  }
  const shockBps = computeLiveSensitivityPreviewBps(sensitivityBps);
  if (shockBps < 0) {
    return `En -20% de bolsa caería ${formatBpsToPercent(shockBps, { decimals: 1 })}`;
  }
  if (shockBps > 0) {
    return `En -20% de bolsa subiría ${formatBpsToPercent(shockBps, { decimals: 1, showSign: true })}`;
  }
  return "En -20% de bolsa permanecería estable (0,0%)";
}

export interface VehicleDiagnosticsPresentation {
  readonly badgeLabel: string;
  readonly badgeVariant: "positive" | "warning" | "neutral";
  readonly sampleHealthy: boolean;
  readonly rSquaredHealthy: boolean;
  readonly explanation: string | null;
}

export function getVehicleDiagnosticsPresentation(
  vehicle: StressTestVehicleImpactDto,
): VehicleDiagnosticsPresentation {
  const { diagnostics } = vehicle;
  const hasInstrument = diagnostics.linkedAnalysisInstrumentId !== null;
  const sampleHealthy =
    diagnostics.commonMonthsCount >= STRESS_MIN_COMMON_MONTHS &&
    diagnostics.downMonthsCount >= STRESS_MIN_DOWN_MONTHS;
  const rSquaredHealthy =
    diagnostics.rSquaredBps !== null &&
    diagnostics.rSquaredBps >= STRESS_MIN_RSQUARED_BPS;
  const hasCapture = diagnostics.downsideCaptureBps !== null;

  if (!hasInstrument) {
    return {
      badgeLabel: "Sin histórico en Análisis",
      badgeVariant: "neutral",
      sampleHealthy: false,
      rSquaredHealthy: false,
      explanation:
        "Este vehículo no tiene serie mensual vinculada en Análisis, por lo que en modo Automático se aplica un Proxy de categoría.",
    };
  }

  if (!sampleHealthy) {
    return {
      badgeLabel: "Degradado a proxy",
      badgeVariant: "warning",
      sampleHealthy: false,
      rSquaredHealthy,
      explanation:
        "La muestra común es inferior a 24 meses o tiene menos de 6 meses bajistas de referencia, por lo que en modo Automático se aplica un Proxy de categoría.",
    };
  }

  if (!rSquaredHealthy) {
    return {
      badgeLabel: "Degradado a proxy",
      badgeVariant: "warning",
      sampleHealthy: true,
      rSquaredHealthy: false,
      explanation:
        "El R² es inferior al 30%: este activo se mueve de forma independiente a la bolsa global, por lo que en modo Automático se aplica un Proxy de categoría.",
    };
  }

  if (!hasCapture) {
    return {
      badgeLabel: "Degradado a proxy",
      badgeVariant: "warning",
      sampleHealthy: true,
      rSquaredHealthy: true,
      explanation:
        "No se pudo calcular el Downside Capture con el histórico disponible, por lo que en modo Automático se aplica un Proxy de categoría.",
    };
  }

  return {
    badgeLabel: "Dato real apto",
    badgeVariant: "positive",
    sampleHealthy: true,
    rSquaredHealthy: true,
    explanation: null,
  };
}
