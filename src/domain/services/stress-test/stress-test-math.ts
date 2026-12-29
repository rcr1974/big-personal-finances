import { ValidationError } from "@/domain/errors/DomainError";

export const BPS_SCALE_BIGINT = 10_000n;
export const TENTHS_SCALE_BIGINT = 10n;
export const MIN_VEHICLE_SHOCK_BPS = -9900;
export const MAX_VEHICLE_SHOCK_BPS = 5000;

export interface AppliedShockCents {
  readonly estimatedImpactCents: number;
  readonly postStressValueCents: number;
}

export function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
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

export function computeEffectiveShockBps(
  scenarioShockBps: number,
  sensitivityBps: number,
): number {
  const rawShockBps = Number(
    roundHalfAwayFromZero(
      BigInt(scenarioShockBps) * BigInt(sensitivityBps),
      BPS_SCALE_BIGINT,
    ),
  );
  return normalizeZero(
    clampInt(rawShockBps, MIN_VEHICLE_SHOCK_BPS, MAX_VEHICLE_SHOCK_BPS),
  );
}

export function applyShockCents(
  currentValueCents: number,
  shockBps: number,
): AppliedShockCents {
  if (currentValueCents <= 0) {
    return {
      estimatedImpactCents: 0,
      postStressValueCents: 0,
    };
  }
  const rawImpactCents = Number(
    roundHalfAwayFromZero(
      BigInt(currentValueCents) * BigInt(shockBps),
      BPS_SCALE_BIGINT,
    ),
  );
  const postStressValueCents = Math.max(0, currentValueCents + rawImpactCents);
  const estimatedImpactCents = normalizeZero(
    postStressValueCents - currentValueCents,
  );
  return {
    estimatedImpactCents,
    postStressValueCents: normalizeZero(postStressValueCents),
  };
}

export function computeWeightBps(
  partCents: number,
  totalCents: number,
): number {
  if (totalCents <= 0 || partCents <= 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(partCents) * BPS_SCALE_BIGINT,
        BigInt(totalCents),
      ),
    ),
  );
}

export function computeDrawdownBps(
  impactCents: number,
  baseValueCents: number,
): number {
  if (baseValueCents <= 0 || impactCents === 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(impactCents) * BPS_SCALE_BIGINT,
        BigInt(baseValueCents),
      ),
    ),
  );
}

export function computeLossContributionBps(
  impactCents: number,
  totalLossAbsCents: number,
): number {
  if (impactCents >= 0 || totalLossAbsCents <= 0) {
    return 0;
  }
  const lossAbs = BigInt(-impactCents);
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        lossAbs * BPS_SCALE_BIGINT,
        BigInt(totalLossAbsCents),
      ),
    ),
  );
}

export function computeAverageCents(
  totalCents: bigint,
  count: number,
): number {
  if (count <= 0) {
    return 0;
  }
  return normalizeZero(Number(roundHalfAwayFromZero(totalCents, BigInt(count))));
}

export function computeRunwayTenths(
  safetyBucketCents: number,
  monthlyExpenseCents: number,
): number | null {
  if (monthlyExpenseCents <= 0) {
    return null;
  }
  if (safetyBucketCents <= 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(safetyBucketCents) * TENTHS_SCALE_BIGINT,
        BigInt(monthlyExpenseCents),
      ),
    ),
  );
}

export function computeRecoveryCoverageBps(
  safetyBucketCents: number,
  monthlyExpenseCents: number,
  recoveryMonths: number,
): number | null {
  if (monthlyExpenseCents <= 0 || recoveryMonths <= 0) {
    return null;
  }
  if (safetyBucketCents <= 0) {
    return 0;
  }
  return normalizeZero(
    Number(
      roundHalfAwayFromZero(
        BigInt(safetyBucketCents) * BPS_SCALE_BIGINT,
        BigInt(monthlyExpenseCents) * BigInt(recoveryMonths),
      ),
    ),
  );
}
