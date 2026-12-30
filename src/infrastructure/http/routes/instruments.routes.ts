import { Hono } from "hono";
import { z } from "zod";
import type { InstrumentsUseCases } from "@/infrastructure/di/container";
import { parseXRayOverlapQuery } from "@/infrastructure/http/helpers/parse-enrichment-query";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import {
  nonEmptyQueryParam,
  parseQuantitativeAnalyticsQuery,
} from "@/infrastructure/http/helpers/parse-quantitative-query";
import type { AppEnv } from "@/infrastructure/http/types";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import { GetInstrumentDividendsResponseSchema } from "@/shared/contracts/dividends.contract";
import {
  AnalysisInstrumentDtoSchema,
  AnalysisYearSchema,
  ComparisonQuerySchema,
  CreateAnalysisInstrumentInputSchema,
  CsvImportApplyInputSchema,
  CsvImportApplyResponseSchema,
  CsvImportPreviewInputSchema,
  CsvImportPreviewResponseSchema,
  InstrumentComparisonResponseSchema,
  InstrumentDetailQuerySchema,
  InstrumentDetailResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
  UpdateAnalysisInstrumentInputSchema,
  UpsertAnnualReturnsByYearInputSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsInputSchema,
  UpsertAnnualReturnsResponseSchema,
  UpsertMonthlyReturnsInputSchema,
  UpsertMonthlyReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  QuantitativeComparisonAnalyticsResponseSchema,
  QuantitativeDetailAnalyticsResponseSchema,
} from "@/shared/contracts/quantitative-analytics.contract";
import {
  GetInstrumentXRayResponseSchema,
  ListKnownXRayHoldingsResponseSchema,
  SaveManualXRayCompositionInputSchema,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";

const InstrumentIdParamSchema = z
  .string()
  .uuid("Identificador de instrumento no válido");

const YearParamSchema = z
  .string()
  .regex(/^\d{4}$/, "Año no válido")
  .transform((value) => Number(value))
  .pipe(AnalysisYearSchema);

function registerStaticInstrumentRoutes(
  router: Hono<AppEnv>,
  useCases: InstrumentsUseCases,
): void {
  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.list.execute(userId);
    return c.json(ListAnalysisInstrumentsResponseSchema.parse(result), 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateAnalysisInstrumentInputSchema);
    const created = await useCases.create.execute(userId, input);
    return c.json(AnalysisInstrumentDtoSchema.parse(created), 201);
  });

  router.get("/comparison", async (c) => {
    const userId = c.get("userId");
    const query = ComparisonQuerySchema.parse({
      fromYear: nonEmptyQueryParam(c.req.query("fromYear")),
      toYear: nonEmptyQueryParam(c.req.query("toYear")),
      onlyCommonYears: nonEmptyQueryParam(c.req.query("onlyCommonYears")),
    });
    const result = await useCases.getComparison.execute(userId, {
      fromYear: query.fromYear,
      toYear: query.toYear,
      onlyCommonYears: query.onlyCommonYears,
    });
    return c.json(InstrumentComparisonResponseSchema.parse(result), 200);
  });

  router.get("/analytics", async (c) => {
    const userId = c.get("userId");
    const query = parseQuantitativeAnalyticsQuery(c);
    const result = await useCases.getQuantitativeAnalytics.execute(
      userId,
      query,
    );
    return c.json(
      QuantitativeComparisonAnalyticsResponseSchema.parse(result),
      200,
    );
  });

  router.get("/xray-overlap", async (c) => {
    const userId = c.get("userId");
    const query = parseXRayOverlapQuery(c);
    const result = await useCases.getXRayOverlap.execute(
      userId,
      "analysis",
      query,
    );
    return c.json(XRayOverlapResponseSchema.parse(result), 200);
  });

  router.get("/xray-known-holdings", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.listKnownXRayHoldings.execute(userId);
    return c.json(ListKnownXRayHoldingsResponseSchema.parse(result), 200);
  });

  router.put("/annual-returns/by-year", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpsertAnnualReturnsByYearInputSchema);
    const result = await useCases.upsertAnnualReturnsByYear.execute(
      userId,
      input,
    );
    return c.json(UpsertAnnualReturnsByYearResponseSchema.parse(result), 200);
  });
}

function registerInstrumentReturnRoutes(
  router: Hono<AppEnv>,
  useCases: InstrumentsUseCases,
): void {
  router.put("/:id/annual-returns", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpsertAnnualReturnsInputSchema);
    const result = await useCases.upsertAnnualReturns.execute(
      userId,
      instrumentId,
      input,
    );
    return c.json(UpsertAnnualReturnsResponseSchema.parse(result), 200);
  });

  router.delete("/:id/annual-returns/:year", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const year = YearParamSchema.parse(c.req.param("year"));
    await useCases.deleteAnnualReturn.execute(userId, instrumentId, year);
    return c.body(null, 204);
  });

  router.put("/:id/monthly-returns", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpsertMonthlyReturnsInputSchema);
    const result = await useCases.upsertMonthlyReturns.execute(
      userId,
      instrumentId,
      input,
    );
    return c.json(UpsertMonthlyReturnsResponseSchema.parse(result), 200);
  });

  router.delete("/:id/monthly-returns/:yearMonth", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const yearMonth = YearMonthSchema.parse(c.req.param("yearMonth"));
    await useCases.deleteMonthlyReturn.execute(userId, instrumentId, yearMonth);
    return c.body(null, 204);
  });

  router.post("/:id/import-csv/preview", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, CsvImportPreviewInputSchema);
    const result = await useCases.previewCsvImport.execute(
      userId,
      instrumentId,
      input,
    );
    return c.json(CsvImportPreviewResponseSchema.parse(result), 200);
  });

  router.post("/:id/import-csv/apply", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, CsvImportApplyInputSchema);
    const result = await useCases.importCsv.execute(
      userId,
      instrumentId,
      input,
    );
    return c.json(CsvImportApplyResponseSchema.parse(result), 200);
  });
}

function registerInstrumentItemRoutes(
  router: Hono<AppEnv>,
  useCases: InstrumentsUseCases,
): void {
  router.get("/:id/detail", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const query = InstrumentDetailQuerySchema.parse({
      year: nonEmptyQueryParam(c.req.query("year")),
    });
    const result = await useCases.getDetail.execute(userId, instrumentId, {
      year: query.year,
    });
    return c.json(InstrumentDetailResponseSchema.parse(result), 200);
  });

  router.get("/:id/analytics", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const query = parseQuantitativeAnalyticsQuery(c);
    const result = await useCases.getDetailAnalytics.execute(
      userId,
      instrumentId,
      query,
    );
    return c.json(
      QuantitativeDetailAnalyticsResponseSchema.parse(result),
      200,
    );
  });

  router.get("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const result = await useCases.getXRay.execute(
      userId,
      "analysis",
      instrumentId,
    );
    return c.json(GetInstrumentXRayResponseSchema.parse(result), 200);
  });

  router.put("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, SaveManualXRayCompositionInputSchema);
    const result = await useCases.saveXRay.execute(
      userId,
      "analysis",
      instrumentId,
      input,
    );
    return c.json(GetInstrumentXRayResponseSchema.parse(result), 200);
  });

  router.get("/:id/dividends", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const result = await useCases.getDividends.execute(
      userId,
      "analysis",
      instrumentId,
    );
    return c.json(GetInstrumentDividendsResponseSchema.parse(result), 200);
  });

  registerInstrumentReturnRoutes(router, useCases);

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateAnalysisInstrumentInputSchema);
    const updated = await useCases.update.execute(userId, instrumentId, input);
    return c.json(AnalysisInstrumentDtoSchema.parse(updated), 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = InstrumentIdParamSchema.parse(c.req.param("id"));
    await useCases.remove.execute(userId, instrumentId);
    return c.body(null, 204);
  });
}

export function createInstrumentsRoutes(
  useCases: InstrumentsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // Rutas estáticas antes que rutas parametrizadas /:id
  registerStaticInstrumentRoutes(router, useCases);
  registerInstrumentItemRoutes(router, useCases);

  return router;
}
