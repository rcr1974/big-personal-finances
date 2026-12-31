import { Hono } from "hono";
import type { MarketDataUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  GetInstrumentDividendsResponseSchema,
  RefreshInstrumentDividendsInputSchema,
} from "@/shared/contracts/dividends.contract";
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
  GetMarketFundSheetResponseSchema,
  SyncMarketFundSheetInputSchema,
  SyncMarketFundSheetResponseSchema,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  PreviewWatchlistYahooProfileInputSchema,
  PreviewWatchlistYahooProfileResponseSchema,
} from "@/shared/contracts/profile-enrichment.contract";
import {
  GetInstrumentXRayResponseSchema,
  PreviewYahooXRayInputSchema,
  PreviewYahooXRayResponseSchema,
  RefreshInstrumentXRayBatchInputSchema,
  RefreshInstrumentXRayBatchResponseSchema,
  RefreshInstrumentXRayInputSchema,
} from "@/shared/contracts/xray.contract";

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

  router.post("/yahoo/xray/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooXRayInputSchema);
    const result = await useCases.previewYahooXRay.execute(userId, input);
    return c.json(PreviewYahooXRayResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/xray/refresh", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, RefreshInstrumentXRayInputSchema);
    const result = await useCases.refreshInstrumentXRay.execute(userId, input);
    return c.json(GetInstrumentXRayResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/xray/refresh-batch", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(
      c,
      RefreshInstrumentXRayBatchInputSchema,
    );
    const result = await useCases.refreshInstrumentXRayBatch.execute(
      userId,
      input,
    );
    return c.json(RefreshInstrumentXRayBatchResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/dividends/refresh", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(
      c,
      RefreshInstrumentDividendsInputSchema,
    );
    const result = await useCases.refreshInstrumentDividends.execute(
      userId,
      input,
    );
    return c.json(GetInstrumentDividendsResponseSchema.parse(result), 200);
  });

  router.get("/fund-sheet/:ticker", async (c) => {
    const userId = c.get("userId");
    const ticker = YahooTickerSchema.parse(c.req.param("ticker"));
    const result = await useCases.getMarketFundSheet.execute(userId, ticker);
    return c.json(GetMarketFundSheetResponseSchema.parse(result), 200);
  });

  router.post("/yahoo/fund-sheet/sync", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, SyncMarketFundSheetInputSchema);
    const result = await useCases.syncMarketFundSheet.execute(userId, input);
    return c.json(SyncMarketFundSheetResponseSchema.parse(result), 200);
  });

  return router;
}
