import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { bucketTargets } from "@/infrastructure/persistence/drizzle/schema";

export type BucketTargetRow = typeof bucketTargets.$inferSelect;
export type NewBucketTargetRow = typeof bucketTargets.$inferInsert;

export function mapRowToBucketTarget(row: BucketTargetRow): BucketTarget {
  return {
    id: row.id,
    userId: row.userId,
    bucketKey: row.bucketKey,
    targetBps: row.targetBps,
    toleranceBps: row.toleranceBps,
    updatedAt: row.updatedAt,
  };
}

export function mapBucketTargetToRow(
  userId: string,
  target: BucketTarget,
): NewBucketTargetRow {
  return {
    id: target.id,
    userId,
    bucketKey: target.bucketKey,
    targetBps: target.targetBps,
    toleranceBps: target.toleranceBps,
    updatedAt: target.updatedAt,
  };
}
