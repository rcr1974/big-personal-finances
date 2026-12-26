import { Hono } from "hono";
import type { MarketDataUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  ApplyYahooMonthlyBatchInputSchema,
  ApplyYahooMonthlyBatchResponseSchema,
  ApplyYahooRangeInputSchema,
  ApplyYahooRangeResponseSchema,
  PreviewYahooMonthlyBatchInputSchema,
  PreviewYahooMonthlyBatchResponseSchema,
  PreviewYahooRangeInputSchema,
  PreviewYahooRangeResponseSchema,
  SearchYahooSymbolsResponseSchema,
  YahooSearchQuerySchema,
} from "@/shared/contracts/market-data.contract";
import {
  PreviewWatchlistYahooProfileInputSchema,
  PreviewWatchlistYahooProfileResponseSchema,
} from "@/shared/contracts/profile-enrichment.contract";

export function createMarketDataRoutes(
  useCases: MarketDataUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/yahoo/search", async (c) => {
    const userId = c.get("userId");
    const query = YahooSearchQuerySchema.parse({
      q: c.req.query("q") ?? "",
    });
    const result = await useCases.searchYahooSymbols.execute(userId, query);
    return c.json(SearchYahooSymbolsResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/range/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooRangeInputSchema);
    const result = await useCases.previewYahooRange.execute(userId, input);
    return c.json(PreviewYahooRangeResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/range/apply", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, ApplyYahooRangeInputSchema);
    const result = await useCases.applyYahooRange.execute(userId, input);
    return c.json(ApplyYahooRangeResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/monthly-batch/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooMonthlyBatchInputSchema);
    const result = await useCases.previewYahooMonthlyBatch.execute(
      userId,
      input,
    );
    return c.json(PreviewYahooMonthlyBatchResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/monthly-batch/apply", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, ApplyYahooMonthlyBatchInputSchema);
    const result = await useCases.applyYahooMonthlyBatch.execute(userId, input);
    return c.json(ApplyYahooMonthlyBatchResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/profile/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(
      c,
      PreviewWatchlistYahooProfileInputSchema,
    );
    const result = await useCases.previewWatchlistYahooProfile.execute(
      userId,
      input,
    );
    return c.json(
      PreviewWatchlistYahooProfileResponseSchema.parse(result),
      200,
    );
  });

  return router;
}
