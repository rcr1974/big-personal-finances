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

  it("acota a 100,00% sectorWeights y assetAllocation entrantes si el proveedor devuelve > 10.000 bps por redondeo", async () => {
    const marketDataProvider: Pick<
      MarketDataProvider,
      "fetchInstrumentSummary"
    > = {
      fetchInstrumentSummary: async () => ({
        symbol: "0P000171H9.F",
        profile: {
          shortName: "Azvalor Internacional FI",
          currency: "EUR",
          assetManager: "Azvalor",
          category: "RV Global",
          terBps: 180,
          aumMillions: 2000,
          aumCurrency: "EUR",
          dividendYieldBps: null,
          description: null,
        },
        xray: {
          stockBps: 9968,
          bondBps: 0,
          cashBps: 33,
          otherBps: 0,
          peHundredths: null,
          pbHundredths: null,
          peCategoryHundredths: null,
          pbCategoryHundredths: null,
          topHoldings: [
            { symbol: "SLB", name: "SLB Ltd", weightBps: 595 },
            { symbol: "GLEN.L", name: "Glencore PLC", weightBps: 497 },
          ],
          sectorWeights: [
            { sector: "energy", weightBps: 5512 },
            { sector: "basic_materials", weightBps: 4490 },
          ],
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
      yahooTicker: "0P000171H9.F",
    });

    const sectorSum = result.sectorWeights.reduce(
      (sum, item) => sum + item.weightBps,
      0,
    );
    const allocSum =
      (result.assetAllocation.stockBps ?? 0) +
      (result.assetAllocation.bondBps ?? 0) +
      (result.assetAllocation.cashBps ?? 0) +
      (result.assetAllocation.otherBps ?? 0);

    expect(sectorSum).toBe(10_000);
    expect(allocSum).toBe(10_000);
  });
});
