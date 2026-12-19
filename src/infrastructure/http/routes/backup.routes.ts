import { Hono } from "hono";
import type { BackupUseCases } from "@/infrastructure/di/container";
import type { AppEnv } from "@/infrastructure/http/types";
import { BackupFileSchema } from "@/shared/contracts/backup.contract";

export function createBackupRoutes(useCases: BackupUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/export", async (c) => {
    const userId = c.get("userId");
    const backup = await useCases.exportJson.execute(userId);
    return c.json(BackupFileSchema.parse(backup), 200);
  });

  return router;
}
