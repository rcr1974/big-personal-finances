import { Hono } from "hono";
import type { BackupUseCases } from "@/infrastructure/di/container";
import { parseRawJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { createBackupBodyLimitMiddleware } from "@/infrastructure/http/middleware/security";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  BackupFileV10Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
} from "@/shared/contracts/backup.contract";

export function createBackupRoutes(useCases: BackupUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const backupBodyLimit = createBackupBodyLimitMiddleware();

  router.get("/export", async (c) => {
    const userId = c.get("userId");
    const backup = await useCases.exportJson.execute(userId);
    return c.json(BackupFileV10Schema.parse(backup), 200);
  });

  router.post("/preview", backupBodyLimit, async (c) => {
    const userId = c.get("userId");
    const rawPayload = await parseRawJsonBody(c);
    const preview = await useCases.previewImport.execute(userId, rawPayload);
    return c.json(PreviewBackupImportResponseSchema.parse(preview), 200);
  });

  router.post("/import", backupBodyLimit, async (c) => {
    const userId = c.get("userId");
    const rawPayload = await parseRawJsonBody(c);
    const result = await useCases.importJson.execute(userId, rawPayload);
    return c.json(ImportBackupResponseSchema.parse(result), 200);
  });

  return router;
}
