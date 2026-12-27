import { Hono } from "hono";
import type { SettingsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  AppSettingsDtoSchema,
  LoadDemoDataInputSchema,
  LoadDemoDataResponseSchema,
  ResetAppDataInputSchema,
  ResetAppDataResponseSchema,
  UpdateSettingsInputSchema,
} from "@/shared/contracts/settings.contract";

export function createSettingsRoutes(useCases: SettingsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const settings = await useCases.get.execute(userId);
    return c.json(AppSettingsDtoSchema.parse(settings), 200);
  });

  router.patch("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpdateSettingsInputSchema);
    const updated = await useCases.update.execute(userId, input);
    return c.json(AppSettingsDtoSchema.parse(updated), 200);
  });

  router.post("/demo-data", async (c) => {
    const userId = c.get("userId");
    await parseJsonBody(c, LoadDemoDataInputSchema);
    const result = await useCases.loadDemoData.execute(userId);
    return c.json(LoadDemoDataResponseSchema.parse(result), 200);
  });

  router.post("/reset", async (c) => {
    const userId = c.get("userId");
    await parseJsonBody(c, ResetAppDataInputSchema);
    const result = await useCases.resetAppData.execute(userId);
    return c.json(ResetAppDataResponseSchema.parse(result), 200);
  });

  return router;
}
