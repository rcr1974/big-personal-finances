import { Hono } from "hono";
import { z } from "zod";
import type { WatchlistUseCases } from "@/infrastructure/di/container";
import { parseXRayOverlapQuery } from "@/infrastructure/http/helpers/parse-enrichment-query";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import {
  nonEmptyQueryParam,
  parseQuantitativeAnalyticsQuery,
  parseWatchlistQuantitativeAnalyticsQuery,
} from "@/infrastructure/http/helpers/parse-quantitative-query";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import { GetInstrumentDividendsResponseSchema } from "@/shared/contracts/dividends.contract";
import {
  AnalysisYearSchema,
  CsvImportApplyInputSchema,
  CsvImportApplyResponseSchema,
  CsvImportPreviewInputSchema,
  CsvImportPreviewResponseSchema,
  InstrumentDetailQuerySchema,
  UpsertAnnualReturnsByYearInputSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsInputSchema,
  UpsertAnnualReturnsResponseSchema,
  UpsertMonthlyReturnsInputSchema,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  CopyWatchlistToAnalysisInputSchema,
  CopyWatchlistToAnalysisResponseSchema,
  CreateWatchlistInstrumentInputSchema,
  ListWatchlistInstrumentsResponseSchema,
  UpdateWatchlistInstrumentInputSchema,
  WatchlistComparisonQuerySchema,
  WatchlistComparisonResponseSchema,
  WatchlistDetailResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";
import {
  QuantitativeComparisonAnalyticsResponseSchema,
  QuantitativeDetailAnalyticsResponseSchema,
} from "@/shared/contracts/quantitative-analytics.contract";
import {
  GetInstrumentXRayResponseSchema,
  SaveManualXRayCompositionInputSchema,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";

const WatchlistIdParamSchema = z
  .string()
  .uuid("Identificador de instrumento de Watchlist no válido");

const YearParamSchema = z
  .string()
  .regex(/^\d{4}$/, "Año no válido")
  .transform((value) => Number(value))
  .pipe(AnalysisYearSchema);

function registerStaticWatchlistRoutes(
  router: Hono<AppEnv>,
  useCases: WatchlistUseCases,
): void {
  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.list.execute(userId);
    return sendValidatedJson(c, ListWatchlistInstrumentsResponseSchema, result);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateWatchlistInstrumentInputSchema);
    const created = await useCases.create.execute(userId, input);
    return sendValidatedJson(c, WatchlistInstrumentDtoSchema, created, 201);
  });

  router.get("/comparison", async (c) => {
    const userId = c.get("userId");
    const query = WatchlistComparisonQuerySchema.parse({
      fromYear: nonEmptyQueryParam(c.req.query("fromYear")),
      toYear: nonEmptyQueryParam(c.req.query("toYear")),
      onlyCommonYears: nonEmptyQueryParam(c.req.query("onlyCommonYears")),
      type: nonEmptyQueryParam(c.req.query("type")),
      tag: nonEmptyQueryParam(c.req.query("tag")),
      portfolioFilter: nonEmptyQueryParam(c.req.query("portfolioFilter")),
    });
    const result = await useCases.getComparison.execute(userId, {
      fromYear: query.fromYear,
      toYear: query.toYear,
      onlyCommonYears: query.onlyCommonYears,
      type: query.type,
      tag: query.tag,
      portfolioFilter: query.portfolioFilter,
    });
    return sendValidatedJson(c, WatchlistComparisonResponseSchema, result);
  });

  router.get("/analytics", async (c) => {
    const userId = c.get("userId");
    const query = parseWatchlistQuantitativeAnalyticsQuery(c);
    const result = await useCases.getQuantitativeAnalytics.execute(
      userId,
      query,
    );
    return sendValidatedJson(
      c,
      QuantitativeComparisonAnalyticsResponseSchema,
      result,
    );
  });

  router.get("/xray-overlap", async (c) => {
    const userId = c.get("userId");
    const query = parseXRayOverlapQuery(c);
    const result = await useCases.getXRayOverlap.execute(
      userId,
      "watchlist",
      query,
    );
    return sendValidatedJson(c, XRayOverlapResponseSchema, result);
  });

  router.put("/annual-returns/by-year", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpsertAnnualReturnsByYearInputSchema);
    const result = await useCases.upsertAnnualReturnsByYear.execute(
      userId,
      input,
    );
    return sendValidatedJson(c, UpsertAnnualReturnsByYearResponseSchema, result);
  });
}

function registerWatchlistReturnRoutes(
  router: Hono<AppEnv>,
  useCases: WatchlistUseCases,
): void {
  router.put("/:id/annual-returns", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpsertAnnualReturnsInputSchema);
    const result = await useCases.upsertAnnualReturns.execute(
      userId,
      instrumentId,
      input,
    );
    return sendValidatedJson(c, UpsertAnnualReturnsResponseSchema, result);
  });

  router.delete("/:id/annual-returns/:year", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const year = YearParamSchema.parse(c.req.param("year"));
    await useCases.deleteAnnualReturn.execute(userId, instrumentId, year);
    return c.body(null, 204);
  });

  router.put("/:id/monthly-returns", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpsertMonthlyReturnsInputSchema);
    const result = await useCases.upsertMonthlyReturns.execute(
      userId,
      instrumentId,
      input,
    );
    return sendValidatedJson(c, UpsertMonthlyReturnsResponseSchema, result);
  });

  router.delete("/:id/monthly-returns/:yearMonth", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const yearMonth = YearMonthSchema.parse(c.req.param("yearMonth"));
    await useCases.deleteMonthlyReturn.execute(userId, instrumentId, yearMonth);
    return c.body(null, 204);
  });

  router.post("/:id/import-csv/preview", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, CsvImportPreviewInputSchema);
    const result = await useCases.previewCsvImport.execute(
      userId,
      instrumentId,
      input,
    );
    return sendValidatedJson(c, CsvImportPreviewResponseSchema, result);
  });

  router.post("/:id/import-csv/apply", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, CsvImportApplyInputSchema);
    const result = await useCases.importCsv.execute(
      userId,
      instrumentId,
      input,
    );
    return sendValidatedJson(c, CsvImportApplyResponseSchema, result);
  });
}

function registerWatchlistItemRoutes(
  router: Hono<AppEnv>,
  useCases: WatchlistUseCases,
): void {
  router.get("/:id/detail", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const query = InstrumentDetailQuerySchema.parse({
      year: nonEmptyQueryParam(c.req.query("year")),
    });
    const result = await useCases.getDetail.execute(userId, instrumentId, {
      year: query.year,
    });
    return sendValidatedJson(c, WatchlistDetailResponseSchema, result);
  });

  router.get("/:id/analytics", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const query = parseQuantitativeAnalyticsQuery(c);
    const result = await useCases.getDetailAnalytics.execute(
      userId,
      instrumentId,
      query,
    );
    return sendValidatedJson(
      c,
      QuantitativeDetailAnalyticsResponseSchema,
      result,
    );
  });

  router.get("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const result = await useCases.getXRay.execute(
      userId,
      "watchlist",
      instrumentId,
    );
    return sendValidatedJson(c, GetInstrumentXRayResponseSchema, result);
  });

  router.put("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, SaveManualXRayCompositionInputSchema);
    const result = await useCases.saveXRay.execute(
      userId,
      "watchlist",
      instrumentId,
      input,
    );
    return sendValidatedJson(c, GetInstrumentXRayResponseSchema, result);
  });

  router.get("/:id/dividends", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const result = await useCases.getDividends.execute(
      userId,
      "watchlist",
      instrumentId,
    );
    return sendValidatedJson(c, GetInstrumentDividendsResponseSchema, result);
  });

  registerWatchlistReturnRoutes(router, useCases);

  router.post("/:id/copy-to-analysis", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, CopyWatchlistToAnalysisInputSchema);
    const result = await useCases.copyToAnalysis.execute(
      userId,
      instrumentId,
      input,
    );
    return sendValidatedJson(c, CopyWatchlistToAnalysisResponseSchema, result);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateWatchlistInstrumentInputSchema);
    const updated = await useCases.update.execute(userId, instrumentId, input);
    return sendValidatedJson(c, WatchlistInstrumentDtoSchema, updated);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    await useCases.remove.execute(userId, instrumentId);
    return c.body(null, 204);
  });
}

export function createWatchlistRoutes(
  useCases: WatchlistUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // Rutas estáticas antes que rutas parametrizadas /:id
  registerStaticWatchlistRoutes(router, useCases);
  registerWatchlistItemRoutes(router, useCases);

  return router;
}
