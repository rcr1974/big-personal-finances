import { Hono } from "hono";
import type { DashboardUseCases } from "@/infrastructure/di/container";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  GetDashboardQuerySchema,
  GetDashboardSnapshotResponseSchema,
} from "@/shared/contracts/dashboard.contract";

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createDashboardRoutes(
  useCases: DashboardUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = GetDashboardQuerySchema.parse({
      range: nonEmptyQueryParam(c.req.query("range")),
    });

    const result = await useCases.getSnapshot.execute(userId, {
      range: query.range,
    });

    return sendValidatedJson(
      c,
      GetDashboardSnapshotResponseSchema,
      result,
      200,
    );
  });

  return router;
}
