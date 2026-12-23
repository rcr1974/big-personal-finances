import { Hono } from "hono";
import { z } from "zod";
import type { WatchlistUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  AnalysisYearSchema,
  UpsertAnnualReturnsByYearInputSchema,
  UpsertAnnualReturnsByYearResponseSchema,
  UpsertAnnualReturnsInputSchema,
  UpsertAnnualReturnsResponseSchema,
} from "@/shared/contracts/instruments.contract";
import {
  CreateWatchlistInstrumentInputSchema,
  ListWatchlistInstrumentsResponseSchema,
  UpdateWatchlistInstrumentInputSchema,
  WatchlistComparisonQuerySchema,
  WatchlistComparisonResponseSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";

const WatchlistIdParamSchema = z
  .string()
  .uuid("Identificador de instrumento de Watchlist no válido");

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

export function createWatchlistRoutes(
  useCases: WatchlistUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // Rutas estáticas antes que rutas parametrizadas /:id
  router.get("/", async (c) => {
    const userId = c.get("userId");
    const result = await useCases.list.execute(userId);
    return c.json(ListWatchlistInstrumentsResponseSchema.parse(result), 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateWatchlistInstrumentInputSchema);
    const created = await useCases.create.execute(userId, input);
    return c.json(WatchlistInstrumentDtoSchema.parse(created), 201);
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
    return c.json(WatchlistComparisonResponseSchema.parse(result), 200);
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
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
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
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const year = YearParamSchema.parse(c.req.param("year"));
    await useCases.deleteAnnualReturn.execute(userId, instrumentId, year);
    return c.body(null, 204);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateWatchlistInstrumentInputSchema);
    const updated = await useCases.update.execute(userId, instrumentId, input);
    return c.json(WatchlistInstrumentDtoSchema.parse(updated), 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const instrumentId = WatchlistIdParamSchema.parse(c.req.param("id"));
    await useCases.remove.execute(userId, instrumentId);
    return c.body(null, 204);
  });

  return router;
}
