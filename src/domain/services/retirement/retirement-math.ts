import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import { normalizeZero } from "@/shared/formatters";

export const BPS_SCALE = 10_000;
export const BPS_SCALE_BIGINT = 10_000n;
export const TENTHS_SCALE_BIGINT = 10n;
export const MONTHS_PER_YEAR = 12;
export const MAX_EFFECTIVE_TAX_RATE = 0.5;
export const MIN_PORTFOLIO_VOLATILITY_BPS = 100;
export const MAX_PORTFOLIO_VOLATILITY_BPS = 2000;

export interface MonthlyGrowthResult {
  readonly nextCapitalCents: number;
  readonly growthCents: number;
}

export interface MonthlyWithdrawalParams {
  readonly capitalCents: number;
  readonly costBasisCents: number;
  readonly netNeededCents: number;
  readonly withdrawalTaxRateBps: number;
}

export interface MonthlyWithdrawalResult {
  readonly depleted: boolean;
  readonly netWithdrawalCents: number;
  readonly grossWithdrawalCents: number;
  readonly estimatedTaxCents: number;
  readonly nextCapitalCents: number;
  readonly nextCostBasisCents: number;
}

export interface ScaleCostBasisParams {
  readonly observedCapitalCents: number;
  readonly observedCostBasisCents: number;
  readonly overrideCapitalCents: number;
}

export function clampInt(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function roundHalfAwayFromZero(
  numerator: bigint,
  denominator: bigint,
): bigint {
  if (denominator === 0n) {
    throw new ValidationError("El denominador no puede ser cero.");
  }
  if (numerator === 0n) {
    return 0n;
  }
  const isNegative = (numerator < 0n) !== (denominator < 0n);
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;
  const roundedAbs = (absNum * 2n + absDen) / (2n * absDen);
  return isNegative ? -roundedAbs : roundedAbs;
}

export function computeMonthlyRealReturnRate(
  annualRealReturnBps: number,
): number {
  if (annualRealReturnBps === 0) {
    return 0;
  }
  const annualFactor = 1 + annualRealReturnBps / BPS_SCALE;
  if (annualFactor <= 0) {
    return -1;
  }
  return Math.pow(annualFactor, 1 / MONTHS_PER_YEAR) - 1;
}

export function applyMonthlyGrowthCents(
  capitalCents: number,
  monthlyRate: number,
): MonthlyGrowthResult {
  if (capitalCents <= 0 || monthlyRate === 0) {
    return {
      nextCapitalCents: Math.max(0, normalizeZero(capitalCents)),
      growthCents: 0,
    };
  }
  const rawGrowth = Math.round(capitalCents * monthlyRate);
  const nextCapitalCents = clampInt(capitalCents + rawGrowth, 0, MAX_SAFE_CENTS);
  const growthCents = normalizeZero(nextCapitalCents - capitalCents);
  return {
    nextCapitalCents: normalizeZero(nextCapitalCents),
    growthCents,
  };
}

export function discountNonIndexedAmountCents(
  amountCents: number,
  referenceInflationBps: number,
  yearsElapsed: number,
): number {
  if (amountCents <= 0 || referenceInflationBps <= 0 || yearsElapsed <= 0) {
    return Math.max(0, normalizeZero(amountCents));
  }
  const erosionFactor = Math.pow(
    1 + referenceInflationBps / BPS_SCALE,
    yearsElapsed,
  );
  return normalizeZero(Math.max(0, Math.round(amountCents / erosionFactor)));
}

function computeEffectiveTaxRate(
  capitalCents: number,
  costBasisCents: number,
  withdrawalTaxRateBps: number,
): number {
  if (capitalCents <= 0 || withdrawalTaxRateBps <= 0) {
    return 0;
  }
  const clampedBasis = clampInt(costBasisCents, 0, capitalCents);
  const gainFraction = Math.max(0, (capitalCents - clampedBasis) / capitalCents);
  const rawRate = (withdrawalTaxRateBps / BPS_SCALE) * gainFraction;
  return Math.min(MAX_EFFECTIVE_TAX_RATE, Math.max(0, rawRate));
}

export function computeMonthlyWithdrawal(
  params: MonthlyWithdrawalParams,
): MonthlyWithdrawalResult {
  const { capitalCents, costBasisCents, netNeededCents, withdrawalTaxRateBps } =
    params;

  if (netNeededCents <= 0) {
    return {
      depleted: false,
      netWithdrawalCents: 0,
      grossWithdrawalCents: 0,
      estimatedTaxCents: 0,
      nextCapitalCents: Math.max(0, normalizeZero(capitalCents)),
      nextCostBasisCents: clampInt(costBasisCents, 0, Math.max(0, capitalCents)),
    };
  }

  if (capitalCents <= 0) {
    return {
      depleted: true,
      netWithdrawalCents: 0,
      grossWithdrawalCents: 0,
      estimatedTaxCents: 0,
      nextCapitalCents: 0,
      nextCostBasisCents: 0,
    };
  }

  const effectiveTaxRate = computeEffectiveTaxRate(
    capitalCents,
    costBasisCents,
    withdrawalTaxRateBps,
  );
  const grossNeededCents = Math.max(
    netNeededCents,
    Math.round(netNeededCents / (1 - effectiveTaxRate)),
  );

  if (grossNeededCents > capitalCents) {
    const estimatedTaxCents = Math.round(capitalCents * effectiveTaxRate);
    return {
      depleted: true,
      grossWithdrawalCents: capitalCents,
      estimatedTaxCents,
      netWithdrawalCents: Math.max(0, capitalCents - estimatedTaxCents),
      nextCapitalCents: 0,
      nextCostBasisCents: 0,
    };
  }

  const nextCapitalCents = capitalCents - grossNeededCents;
  const clampedBasis = clampInt(costBasisCents, 0, capitalCents);
  const nextCostBasisCents =
    nextCapitalCents === 0
      ? 0
      : clampInt(
          Math.round(clampedBasis * (nextCapitalCents / capitalCents)),
          0,
          nextCapitalCents,
        );

  return {
    depleted: false,
    netWithdrawalCents: netNeededCents,
    grossWithdrawalCents: grossNeededCents,
    estimatedTaxCents: grossNeededCents - netNeededCents,
    nextCapitalCents,
    nextCostBasisCents,
  };
}

export function scaleCostBasisForCapitalOverride(
  params: ScaleCostBasisParams,
): number {
  const { observedCapitalCents, observedCostBasisCents, overrideCapitalCents } =
    params;

  if (overrideCapitalCents <= 0) {
    return 0;
  }
  if (observedCapitalCents <= 0) {
    return normalizeZero(overrideCapitalCents);
  }
  const clampedObservedBasis = clampInt(
    observedCostBasisCents,
    0,
    observedCapitalCents,
  );
  const scaled = Number(
    roundHalfAwayFromZero(
      BigInt(overrideCapitalCents) * BigInt(clampedObservedBasis),
      BigInt(observedCapitalCents),
    ),
  );
  return normalizeZero(clampInt(scaled, 0, overrideCapitalCents));
}

export function computeRatioBps(
  numeratorCents: number,
  denominatorCents: number,
): number {
  if (denominatorCents <= 0 || numeratorCents <= 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(numeratorCents) * BPS_SCALE_BIGINT,
        BigInt(denominatorCents),
      ),
    ),
  );
}

export function computeCoverageTenths(
  numeratorCents: number,
  denominatorCents: number,
): number | null {
  if (denominatorCents <= 0) {
    return null;
  }
  if (numeratorCents <= 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(numeratorCents) * TENTHS_SCALE_BIGINT,
        BigInt(denominatorCents),
      ),
    ),
  );
}

export function computePortfolioVolatilityBps(params: {
  readonly amountsCents: readonly number[];
  readonly volatilitiesBps: readonly number[];
  readonly correlationMatrix: readonly (readonly number[])[];
}): number {
  const { amountsCents, volatilitiesBps, correlationMatrix } = params;
  let totalCents = 0;
  for (const amount of amountsCents) {
    if (amount > 0) {
      totalCents += amount;
    }
  }
  if (totalCents <= 0) {
    return MIN_PORTFOLIO_VOLATILITY_BPS;
  }

  let variance = 0;
  for (let i = 0; i < amountsCents.length; i += 1) {
    const amountI = amountsCents[i] ?? 0;
    if (amountI <= 0) {
      continue;
    }
    const weightI = amountI / totalCents;
    const volI = volatilitiesBps[i] ?? 0;
    for (let j = 0; j < amountsCents.length; j += 1) {
      const amountJ = amountsCents[j] ?? 0;
      if (amountJ <= 0) {
        continue;
      }
      const weightJ = amountJ / totalCents;
      const volJ = volatilitiesBps[j] ?? 0;
      const rho = correlationMatrix[i]?.[j] ?? 0;
      variance += weightI * weightJ * volI * volJ * rho;
    }
  }

  const rawVolatilityBps = Math.round(Math.sqrt(Math.max(0, variance)));
  return normalizeZero(
    clampInt(
      rawVolatilityBps,
      MIN_PORTFOLIO_VOLATILITY_BPS,
      MAX_PORTFOLIO_VOLATILITY_BPS,
    ),
  );
}
