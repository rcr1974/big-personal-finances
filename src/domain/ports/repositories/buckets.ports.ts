import type { BucketTarget } from "@/domain/entities";

export interface BucketTargetRepository {
  findAll(userId: string): Promise<BucketTarget[]>;
  upsertMany(userId: string, targets: readonly BucketTarget[]): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly BucketTarget[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
