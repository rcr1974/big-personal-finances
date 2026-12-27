import { Hono } from "hono";
import type { ReportsUseCases } from "@/infrastructure/di/container";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  ExecutiveReportQuerySchema,
  ExecutiveReportResponseSchema,
  ReportsMetadataResponseSchema,
} from "@/shared/contracts/reports.contract";

export function createReportsRoutes(useCases: ReportsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/metadata", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.getMetadata.execute(userId);
    return c.json(ReportsMetadataResponseSchema.parse(result), 200);
  });

  router.get("/executive", async (c) => {
    const userId = c.get("userId");
    const query = ExecutiveReportQuerySchema.parse({
      fromMonth: c.req.query("fromMonth"),
      toMonth: c.req.query("toMonth"),
    });

    const result = await useCases.getExecutive.execute(userId, query);
    return c.json(ExecutiveReportResponseSchema.parse(result), 200);
  });

  return router;
}
