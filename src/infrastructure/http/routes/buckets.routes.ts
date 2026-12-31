import { Hono } from "hono";
import type { BucketsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  BucketsOverviewResponseSchema,
  BulkAssignBucketsInputSchema,
  BulkAssignBucketsResponseSchema,
  UpdateBucketTargetsInputSchema,
  UpdateBucketTargetsResponseSchema,
} from "@/shared/contracts/buckets.contract";

export function createBucketsRoutes(useCases: BucketsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.getOverview.execute(userId);
    return sendValidatedJson(c, BucketsOverviewResponseSchema, result, 200);
  });

  router.put("/targets", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpdateBucketTargetsInputSchema);
    const result = await useCases.updateTargets.execute(userId, input);
    return sendValidatedJson(c, UpdateBucketTargetsResponseSchema, result, 200);
  });

  router.patch("/assignments", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, BulkAssignBucketsInputSchema);
    const result = await useCases.bulkAssign.execute(userId, input);
    return sendValidatedJson(c, BulkAssignBucketsResponseSchema, result, 200);
  });

  return router;
}
