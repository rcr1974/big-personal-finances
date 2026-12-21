import { Hono } from "hono";
import { z } from "zod";
import type { InstrumentsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  AnalysisInstrumentDtoSchema,
  AnalysisYearSchema,
  ComparisonQuerySchema,
  CreateAnalysisInstrumentInputSchema,
  InstrumentComparisonResponseSchema,
  ListAnalysisInstrumentsResponseSchema,
  UpdateAnalysisInstrumentInputSchema,
  UpsertAnnualReturnsByYearInputSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsInputSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";

const InstrumentIdParamSchema = z
  .string()
  .uuid("Identificador de instrumento no válido");

const YearParamSchema = z
  .string()
  .regex(/^\d{4}$/, "Año no válido")
  .transform((value) => Number(value))
  .pipe(AnalysisYearSchema);

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createInstrumentsRoutes(
  useCases: InstrumentsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // Rutas estáticas antes que rutas parametrizadas /:id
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

  router.put("/annual-returns/by-year", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, UpsertAnnualReturnsByYearInputSchema);
    const result = await useCases.upsertAnnualReturnsByYear.execute(
      userId,
      input,
    );
    return c.json(UpsertAnnualReturnsByYearResponseSchema.parse(result), 200);
  });

  // Rutas parametrizadas por instrumento /:id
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

  return router;
}
