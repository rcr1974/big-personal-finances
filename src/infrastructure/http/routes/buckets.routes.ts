import { Hono } from "hono";
import type { BucketsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  BulkAssignBucketsInputSchema,
  BulkAssignBucketsResponseSchema,
  UpdateBucketTargetsInputSchema,
  UpdateBucketTargetsResponseSchema,
} from "@/shared/contracts/buckets.contract";

export function createBucketsRoutes(useCases: BucketsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.put("/targets", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpdateBucketTargetsInputSchema);
    const result = await useCases.updateTargets.execute(userId, input);
    return c.json(UpdateBucketTargetsResponseSchema.parse(result), 200);
  });

  router.patch("/assignments", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, BulkAssignBucketsInputSchema);
    const result = await useCases.bulkAssign.execute(userId, input);
    return c.json(BulkAssignBucketsResponseSchema.parse(result), 200);
  });

  return router;
}
