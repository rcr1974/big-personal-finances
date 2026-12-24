import { ValidationError } from "@/domain/errors/DomainError";
import {
  PatrimonialBucketSchema,
  type PatrimonialBucket,
} from "@/shared/contracts/enums.contract";

export const PATRIMONIAL_BUCKET_ORDER: readonly PatrimonialBucket[] = [
  "safety_liquidity",
  "defensive_income",
  "liquid_growth",
  "alternatives_illiquid",
] as const;

export const BUCKET_TOTAL_TARGET_BPS = 10000;
export const MIN_BUCKET_BPS = 0;
export const MAX_BUCKET_BPS = 10000;
export const MIN_KID_RISK_LEVEL = 0;
export const MAX_KID_RISK_LEVEL = 7;

export interface DefaultBucketTargetConfig {
  readonly targetBps: number;
  readonly toleranceBps: number;
}

export const DEFAULT_BUCKET_TARGETS: Readonly<
  Record<PatrimonialBucket, DefaultBucketTargetConfig>
> = {
  safety_liquidity: { targetBps: 1500, toleranceBps: 500 },
  defensive_income: { targetBps: 3500, toleranceBps: 500 },
  liquid_growth: { targetBps: 4000, toleranceBps: 500 },
  alternatives_illiquid: { targetBps: 1000, toleranceBps: 500 },
};

export interface BucketTarget {
  readonly id: string;
  readonly userId: string;
  readonly bucketKey: PatrimonialBucket;
  readonly targetBps: number;
  readonly toleranceBps: number;
  readonly updatedAt: string;
}

export interface CreateBucketTargetParams {
  readonly id: string;
  readonly userId: string;
  readonly bucketKey: PatrimonialBucket;
  readonly targetBps: number;
  readonly toleranceBps: number;
  readonly updatedAt: string;
}

export function normalizeOptionalBucketKey(
  raw: PatrimonialBucket | null | undefined,
): PatrimonialBucket | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const parsed = PatrimonialBucketSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError("Cubo patrimonial no válido.", {
      field: "bucketKey",
      value: raw,
    });
  }
  return parsed.data;
}

export function normalizeOptionalKidRiskLevel(
  raw: number | null | undefined,
): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (
    !Number.isSafeInteger(raw) ||
    raw < MIN_KID_RISK_LEVEL ||
    raw > MAX_KID_RISK_LEVEL
  ) {
    throw new ValidationError(
      `El nivel KID debe ser un entero entre ${MIN_KID_RISK_LEVEL} y ${MAX_KID_RISK_LEVEL}.`,
      {
        field: "kidRiskLevel",
        min: MIN_KID_RISK_LEVEL,
        max: MAX_KID_RISK_LEVEL,
        value: raw,
      },
    );
  }
  return raw;
}

function validateBucketBps(
  value: number,
  field: "targetBps" | "toleranceBps",
): number {
  if (
    !Number.isSafeInteger(value) ||
    value < MIN_BUCKET_BPS ||
    value > MAX_BUCKET_BPS
  ) {
    throw new ValidationError(
      "El porcentaje en puntos básicos debe ser un entero entre 0 y 10000.",
      { field, min: MIN_BUCKET_BPS, max: MAX_BUCKET_BPS, value },
    );
  }
  return value;
}

export function createBucketTarget(
  params: CreateBucketTargetParams,
): BucketTarget {
  const parsedKey = PatrimonialBucketSchema.safeParse(params.bucketKey);
  if (!parsedKey.success) {
    throw new ValidationError("Cubo patrimonial no válido.", {
      field: "bucketKey",
      value: params.bucketKey,
    });
  }

  const targetBps = validateBucketBps(params.targetBps, "targetBps");
  const toleranceBps = validateBucketBps(params.toleranceBps, "toleranceBps");

  return {
    id: params.id,
    userId: params.userId,
    bucketKey: parsedKey.data,
    targetBps,
    toleranceBps,
    updatedAt: params.updatedAt,
  };
}

export function validateBucketTargetsSet(
  targets: readonly BucketTarget[],
): void {
  if (targets.length !== PATRIMONIAL_BUCKET_ORDER.length) {
    throw new ValidationError(
      "Deben especificarse exactamente los 4 cubos patrimoniales.",
      { field: "targets", count: targets.length },
    );
  }

  const seen = new Set<PatrimonialBucket>();
  let sumBps = 0;

  for (const item of targets) {
    if (seen.has(item.bucketKey)) {
      throw new ValidationError(
        "Deben especificarse exactamente los 4 cubos sin duplicados.",
        { field: "targets", duplicate: item.bucketKey },
      );
    }
    seen.add(item.bucketKey);
    sumBps += item.targetBps;
  }

  if (sumBps !== BUCKET_TOTAL_TARGET_BPS) {
    throw new ValidationError(
      "La suma de los porcentajes objetivo debe ser exactamente 100,00%.",
      { field: "targets", sumBps, expectedBps: BUCKET_TOTAL_TARGET_BPS },
    );
  }
}

export function sortBucketTargetsCanonical<
  T extends { readonly bucketKey: PatrimonialBucket },
>(targets: readonly T[]): T[] {
  const orderMap = new Map<PatrimonialBucket, number>(
    PATRIMONIAL_BUCKET_ORDER.map((key, index) => [key, index]),
  );
  return [...targets].sort(
    (a, b) => (orderMap.get(a.bucketKey) ?? 99) - (orderMap.get(b.bucketKey) ?? 99),
  );
}
