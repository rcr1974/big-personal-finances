import {
  createBucketTarget,
  DEFAULT_BUCKET_TARGETS,
  PATRIMONIAL_BUCKET_ORDER,
  type BucketTarget,
} from "@/domain/entities/BucketTarget";
import type { DemoBuildContext } from "./deterministic-ids";

export function buildDemoBucketTargets(
  ctx: DemoBuildContext,
): readonly BucketTarget[] {
  return PATRIMONIAL_BUCKET_ORDER.map((bucketKey) => {
    const defaults = DEFAULT_BUCKET_TARGETS[bucketKey];
    return createBucketTarget({
      id: ctx.id(`bucket_target:${bucketKey}`),
      userId: ctx.userId,
      bucketKey,
      targetBps: defaults.targetBps,
      toleranceBps: defaults.toleranceBps,
      updatedAt: ctx.nowIso,
    });
  });
}
