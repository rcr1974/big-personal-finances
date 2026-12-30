import { describe, expect, it } from "vitest";
import { PreviewYahooXRayUseCase } from "@/application/use-cases/enrichment/PreviewYahooXRay";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import { YearMonth } from "@/domain/value-objects/YearMonth";

describe("PreviewYahooXRayUseCase", () => {
  it("deduplica posiciones entrantes de Yahoo por clave canónica conservando el mayor peso", async () => {
    const marketDataProvider: Pick<
      MarketDataProvider,
      "fetchInstrumentSummary"
    > = {
      fetchInstrumentSummary: async () => ({
        symbol: "DUP.DE",
        profile: {
          shortName: "ETF Con Duplicados",
          currency: "EUR",
          assetManager: "Vanguard",
          category: "Global",
          terBps: 22,
          aumMillions: 1000,
          aumCurrency: "EUR",
          dividendYieldBps: 150,
          description: null,
        },
        xray: {
          stockBps: 10000,
          bondBps: 0,
          cashBps: 0,
          otherBps: 0,
          peHundredths: 2000,
          pbHundredths: 300,
          peCategoryHundredths: null,
          pbCategoryHundredths: null,
          topHoldings: [
            { symbol: "aapl", name: "Apple Inc.", weightBps: 300 },
            { symbol: "AAPL", name: "Apple Inc.", weightBps: 450 },
            { symbol: null, name: "Apple", weightBps: 200 },
            { symbol: null, name: "Novo Nordisk A/S", weightBps: 120 },
            { symbol: null, name: "Novo Nordisk", weightBps: 90 },
            { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 380 },
          ],
          sectorWeights: [{ sector: "technology", weightBps: 3000 }],
        },
      }),
    };

    const clock: Clock = {
      now: () => new Date("2026-12-30T10:00:00.000Z"),
      nowIso: () => "2026-12-30T10:00:00.000Z",
      todayIso: () => "2026-12-30",
      currentYearMonth: () => YearMonth.of(2026, 12),
    };

    const useCase = new PreviewYahooXRayUseCase({
      marketDataProvider,
      clock,
    });

    const result = await useCase.execute("local-user", {
      yahooTicker: "dup.de",
    });

    expect(result.topHoldings).toEqual([
      {
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 450,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: "MSFT",
        name: "Microsoft Corp.",
        weightBps: 380,
        source: "yahoo",
        yahooWeightBps: null,
      },
      {
        symbol: null,
        name: "Novo Nordisk A/S",
        weightBps: 120,
        source: "yahoo",
        yahooWeightBps: null,
      },
    ]);
  });
});
