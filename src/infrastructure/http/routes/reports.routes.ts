import { Hono } from "hono";
import type { ReportsUseCases } from "@/infrastructure/di/container";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { buildLedgerFilename } from "@/infrastructure/reports/spreadsheet-sanitizer";
import {
  ExecutiveReportQuerySchema,
  ExecutiveReportResponseSchema,
  LedgerReportQuerySchema,
  ReportsMetadataResponseSchema,
} from "@/shared/contracts/reports.contract";

export function createReportsRoutes(useCases: ReportsUseCases): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/metadata", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.getMetadata.execute(userId);
    return sendValidatedJson(c, ReportsMetadataResponseSchema, result, 200);
  });

  router.get("/executive", async (c) => {
    const userId = c.get("userId");
    const query = ExecutiveReportQuerySchema.parse({
      fromMonth: c.req.query("fromMonth"),
      toMonth: c.req.query("toMonth"),
    });

    const result = await useCases.getExecutive.execute(userId, query);
    return sendValidatedJson(c, ExecutiveReportResponseSchema, result, 200);
  });

  router.get("/ledger.xlsx", async (c) => {
    const userId = c.get("userId");
    const query = LedgerReportQuerySchema.parse({
      asOfMonth: c.req.query("asOfMonth"),
    });

    const result = await useCases.generateLedger.execute(userId, query);
    const safeFilename = buildLedgerFilename(result.asOfMonth);

    c.header("Content-Type", result.mimeType);
    c.header("Content-Disposition", `attachment; filename="${safeFilename}"`);
    return c.body(Uint8Array.from(result.content), 200);
  });

  return router;
}
