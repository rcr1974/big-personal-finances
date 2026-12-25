import {
  BUCKET_TOTAL_TARGET_BPS,
  MAX_BUCKET_BPS,
  MAX_KID_RISK_LEVEL,
  MIN_BUCKET_BPS,
  MIN_KID_RISK_LEVEL,
  PATRIMONIAL_BUCKET_ORDER,
} from "@/domain/entities/BucketTarget";
import type { BackupFileV4Dto } from "@/shared/contracts/backup.contract";
import { PatrimonialBucketSchema } from "@/shared/contracts/enums.contract";

type BucketsBackupData = Pick<
  BackupFileV4Dto["data"],
  "accounts" | "vehicles" | "bucketTargets"
>;

interface BucketClassifiedEntity {
  readonly id: string;
  readonly bucketKey: string | null;
  readonly kidRiskLevel: number | null;
}

function validateEntityBucketAndKid(
  errors: string[],
  entityLabel: string,
  entity: BucketClassifiedEntity,
): void {
  if (
    entity.bucketKey !== null &&
    !PatrimonialBucketSchema.safeParse(entity.bucketKey).success
  ) {
    errors.push(
      `${entityLabel} "${entity.id}" (bucketKey): cubo patrimonial inválido ("${String(entity.bucketKey)}").`,
    );
  }
  if (
    entity.kidRiskLevel !== null &&
    (!Number.isSafeInteger(entity.kidRiskLevel) ||
      entity.kidRiskLevel < MIN_KID_RISK_LEVEL ||
      entity.kidRiskLevel > MAX_KID_RISK_LEVEL)
  ) {
    errors.push(
      `${entityLabel} "${entity.id}" (kidRiskLevel): el nivel KID (${String(entity.kidRiskLevel)}) debe ser un entero entre ${MIN_KID_RISK_LEVEL} y ${MAX_KID_RISK_LEVEL}.`,
    );
  }
}

function validateBucketTargets(
  errors: string[],
  bucketTargets: BucketsBackupData["bucketTargets"],
): void {
  const targetIds = new Set<string>();
  const seenBucketKeys = new Set<string>();
  let sumTargetBps = 0;

  for (const target of bucketTargets) {
    if (targetIds.has(target.id)) {
      errors.push(`Objetivo de cubo duplicado con id "${target.id}".`);
    } else {
      targetIds.add(target.id);
    }

    if (!PatrimonialBucketSchema.safeParse(target.bucketKey).success) {
      errors.push(
        `Objetivo de cubo "${target.id}" (bucketKey): cubo patrimonial inválido ("${String(target.bucketKey)}").`,
      );
    } else if (seenBucketKeys.has(target.bucketKey)) {
      errors.push(`Objetivo de cubo duplicado para el cubo "${target.bucketKey}".`);
    } else {
      seenBucketKeys.add(target.bucketKey);
    }

    if (
      !Number.isSafeInteger(target.targetBps) ||
      target.targetBps < MIN_BUCKET_BPS ||
      target.targetBps > MAX_BUCKET_BPS
    ) {
      errors.push(
        `Objetivo de cubo "${target.id}" (targetBps): debe ser un entero entre ${MIN_BUCKET_BPS} y ${MAX_BUCKET_BPS}.`,
      );
    } else {
      sumTargetBps += target.targetBps;
    }

    if (
      !Number.isSafeInteger(target.toleranceBps) ||
      target.toleranceBps < MIN_BUCKET_BPS ||
      target.toleranceBps > MAX_BUCKET_BPS
    ) {
      errors.push(
        `Objetivo de cubo "${target.id}" (toleranceBps): debe ser un entero entre ${MIN_BUCKET_BPS} y ${MAX_BUCKET_BPS}.`,
      );
    }
  }

  if (bucketTargets.length === 0) {
    return;
  }

  if (
    bucketTargets.length !== PATRIMONIAL_BUCKET_ORDER.length ||
    seenBucketKeys.size !== PATRIMONIAL_BUCKET_ORDER.length
  ) {
    errors.push(
      "bucketTargets debe estar vacío o incluir exactamente los 4 cubos patrimoniales sin duplicados.",
    );
  }
  if (sumTargetBps !== BUCKET_TOTAL_TARGET_BPS) {
    errors.push(
      `bucketTargets: la suma de targetBps (${String(sumTargetBps)}) debe ser exactamente ${BUCKET_TOTAL_TARGET_BPS} (100,00%).`,
    );
  }
}

export function validateBucketsSection(
  errors: string[],
  data: BucketsBackupData,
): void {
  for (const account of data.accounts) {
    validateEntityBucketAndKid(errors, "Cuenta", account);
  }
  for (const vehicle of data.vehicles) {
    validateEntityBucketAndKid(errors, "Vehículo", vehicle);
  }
  validateBucketTargets(errors, data.bucketTargets);
}
