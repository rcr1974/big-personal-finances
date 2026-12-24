import { eq, sql } from "drizzle-orm";
import {
  sortBucketTargetsCanonical,
  type BucketTarget,
} from "@/domain/entities/BucketTarget";
import type { BucketTargetRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapBucketTargetToRow,
  mapRowToBucketTarget,
} from "@/infrastructure/persistence/drizzle/mappers/bucket-target.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { bucketTargets } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleBucketTargetRepository implements BucketTargetRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<BucketTarget[]> {
    const rows = await this.db
      .select()
      .from(bucketTargets)
      .where(eq(bucketTargets.userId, userId));

    return sortBucketTargetsCanonical(rows.map(mapRowToBucketTarget));
  }

  async upsertMany(
    userId: string,
    targets: readonly BucketTarget[],
  ): Promise<void> {
    for (const target of targets) {
      await this.db
        .insert(bucketTargets)
        .values(mapBucketTargetToRow(userId, target))
        .onConflictDoUpdate({
          target: [bucketTargets.userId, bucketTargets.bucketKey],
          set: {
            targetBps: target.targetBps,
            toleranceBps: target.toleranceBps,
            updatedAt: target.updatedAt,
          },
        });
    }
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(bucketTargets)
      .where(eq(bucketTargets.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly BucketTarget[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((target) => mapBucketTargetToRow(userId, target));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(bucketTargets).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(bucketTargets)
      .where(eq(bucketTargets.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
