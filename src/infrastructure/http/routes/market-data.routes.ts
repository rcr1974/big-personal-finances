import { Hono } from "hono";
import type { MarketDataUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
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

function registerYahooHistoryRoutes(
  router: Hono<AppEnv>,
  useCases: MarketDataUseCases,
): void {
  router.get("/yahoo/search", async (c) => {
    const userId = c.get("userId");
    const query = YahooSearchQuerySchema.parse({
      q: c.req.query("q") ?? "",
    });
    const result = await useCases.searchYahooSymbols.execute(userId, query);
    return sendValidatedJson(c, SearchYahooSymbolsResponseSchema, result, 200);
  });

  router.post("/yahoo/range/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooRangeInputSchema);
    const result = await useCases.previewYahooRange.execute(userId, input);
    return sendValidatedJson(c, PreviewYahooRangeResponseSchema, result, 200);
  });

  router.post("/yahoo/range/apply", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, ApplyYahooRangeInputSchema);
    const result = await useCases.applyYahooRange.execute(userId, input);
    return sendValidatedJson(c, ApplyYahooRangeResponseSchema, result, 200);
  });

  router.post("/yahoo/monthly-batch/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooMonthlyBatchInputSchema);
    const result = await useCases.previewYahooMonthlyBatch.execute(
      userId,
      input,
    );
    return sendValidatedJson(
      c,
      PreviewYahooMonthlyBatchResponseSchema,
      result,
      200,
    );
  });

  router.post("/yahoo/monthly-batch/apply", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, ApplyYahooMonthlyBatchInputSchema);
    const result = await useCases.applyYahooMonthlyBatch.execute(userId, input);
    return sendValidatedJson(
      c,
      ApplyYahooMonthlyBatchResponseSchema,
      result,
      200,
    );
  });
}

function registerYahooEnrichmentRoutes(
  router: Hono<AppEnv>,
  useCases: MarketDataUseCases,
): void {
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
    return sendValidatedJson(
      c,
      PreviewWatchlistYahooProfileResponseSchema,
      result,
      200,
    );
  });

  router.post("/yahoo/xray/preview", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, PreviewYahooXRayInputSchema);
    const result = await useCases.previewYahooXRay.execute(userId, input);
    return sendValidatedJson(c, PreviewYahooXRayResponseSchema, result, 200);
  });

  router.post("/yahoo/xray/refresh", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, RefreshInstrumentXRayInputSchema);
    const result = await useCases.refreshInstrumentXRay.execute(userId, input);
    return sendValidatedJson(c, GetInstrumentXRayResponseSchema, result, 200);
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
    return sendValidatedJson(
      c,
      RefreshInstrumentXRayBatchResponseSchema,
      result,
      200,
    );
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
    return sendValidatedJson(
      c,
      GetInstrumentDividendsResponseSchema,
      result,
      200,
    );
  });

  router.get("/fund-sheet/:ticker", async (c) => {
    const userId = c.get("userId");
    const ticker = YahooTickerSchema.parse(c.req.param("ticker"));
    const result = await useCases.getMarketFundSheet.execute(userId, ticker);
    return sendValidatedJson(c, GetMarketFundSheetResponseSchema, result, 200);
  });

  router.post("/yahoo/fund-sheet/sync", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, SyncMarketFundSheetInputSchema);
    const result = await useCases.syncMarketFundSheet.execute(userId, input);
    return sendValidatedJson(c, SyncMarketFundSheetResponseSchema, result, 200);
  });
}

export function createMarketDataRoutes(
  useCases: MarketDataUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  registerYahooHistoryRoutes(router, useCases);
  registerYahooEnrichmentRoutes(router, useCases);

  return router;
}
