import { Hono, type Context } from "hono";
import type { BackupUseCases } from "@/infrastructure/di/container";
import { parseRawJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import { createBackupBodyLimitMiddleware } from "@/infrastructure/http/middleware/security";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  BackupFileV11Schema,
  ImportBackupResponseSchema,
  PreviewBackupImportResponseSchema,
} from "@/shared/contracts/backup.contract";

export interface BackupRoutesOptions {
  readonly onSessionRotate?: (c: Context<AppEnv>) => void;
}

export function createBackupRoutes(
  useCases: BackupUseCases,
  options?: BackupRoutesOptions,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const backupBodyLimit = createBackupBodyLimitMiddleware();

  router.get("/export", async (c) => {
    const userId = c.get("userId");
    const backup = await useCases.exportJson.execute(userId);
    return sendValidatedJson(c, BackupFileV11Schema, backup, 200);
  });

  router.post("/preview", backupBodyLimit, async (c) => {
    const userId = c.get("userId");
    const rawPayload = await parseRawJsonBody(c);
    const preview = await useCases.previewImport.execute(userId, rawPayload);
    return sendValidatedJson(c, PreviewBackupImportResponseSchema, preview, 200);
  });

  router.post("/import", backupBodyLimit, async (c) => {
    const userId = c.get("userId");
    const rawPayload = await parseRawJsonBody(c);
    const result = await useCases.importJson.execute(userId, rawPayload);
    options?.onSessionRotate?.(c);
    return sendValidatedJson(c, ImportBackupResponseSchema, result, 200);
  });

  return router;
}
