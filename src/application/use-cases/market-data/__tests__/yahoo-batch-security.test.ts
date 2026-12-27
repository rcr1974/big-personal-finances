import { describe, expect, it, vi } from "vitest";
import { RefreshInstrumentXRayBatchUseCase } from "@/application/use-cases/enrichment/RefreshInstrumentXRayBatch";
import { fetchUniqueTickersSequentially } from "@/application/use-cases/market-data/yahoo-batch-helpers";
import {
  MAX_SUGGEST_TICKERS,
  SuggestMonthlyCloseValuationsUseCase,
} from "@/application/use-cases/monthly-close/SuggestMonthlyCloseValuations";
import { createVehicle } from "@/domain/entities/Vehicle";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDataProvider,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import { MonthlyCloseValuationSuggester } from "@/domain/services/MonthlyCloseValuationSuggester";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const FIXED_CLOCK = {
  now: () => new Date("2026-03-15T10:00:00.000Z"),
  nowIso: () => "2026-03-15T10:00:00.000Z",
  todayIso: () => "2026-03-15",
  currentYearMonth: () => YearMonth.parse("2026-03"),
};

function makeEurSeries(symbol: string, closePrice: string): MarketDailySeries {
  return {
    meta: {
      symbol,
      shortName: symbol,
      exchangeName: "GER",
      currency: "EUR",
    },
    quotes: [{ date: "2026-02-27", closePrice }],
  };
}

describe("Protección de lotes Yahoo y aislamiento de overflow (SEC-08 / SEC-22)", () => {
  it("corta inmediatamente fetchUniqueTickersSequentially cuando Yahoo responde MARKET_DATA_RATE_LIMITED", async () => {
    const fetchDailySeries = vi
      .fn<MarketDataProvider["fetchDailySeries"]>()
      .mockResolvedValueOnce(makeEurSeries("AAA.DE", "100"))
      .mockRejectedValueOnce(
        new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Límite temporal de Yahoo Finance.",
          429,
          { symbol: "BBB.DE" },
        ),
      );

    const provider = { fetchDailySeries } as unknown as MarketDataProvider;
    const outcomes = await fetchUniqueTickersSequentially(
      ["AAA.DE", "BBB.DE", "CCC.DE", "DDD.DE"],
      { fromDate: "2026-02-01", toDate: "2026-02-28" },
      provider,
    );

    expect(fetchDailySeries).toHaveBeenCalledTimes(2);
    expect(outcomes.get("AAA.DE")?.ok).toBe(true);
    expect(outcomes.get("BBB.DE")).toEqual({
      ok: false,
      errorMessage: "Límite temporal de Yahoo Finance.",
    });
    expect(outcomes.get("CCC.DE")).toEqual({
      ok: false,
      errorMessage: "Límite temporal de Yahoo Finance.",
    });
    expect(outcomes.get("DDD.DE")).toEqual({
      ok: false,
      errorMessage: "Límite temporal de Yahoo Finance.",
    });
  });

  it("corta inmediatamente RefreshInstrumentXRayBatchUseCase ante MARKET_DATA_RATE_LIMITED sin consultar tickers restantes", async () => {
    const inst1 = "11111111-1111-4111-8111-111111111111";
    const inst2 = "22222222-2222-4222-8222-222222222222";
    const inst3 = "33333333-3333-4333-8333-333333333333";

    const fakeSummary: MarketInstrumentSummary = {
      symbol: "AAA.DE",
      profile: {
        shortName: "AAA",
        currency: "EUR",
        assetManager: null,
        category: null,
        terBps: null,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        description: null,
      },
      xray: {
        stockBps: 10000,
        bondBps: 0,
        cashBps: 0,
        otherBps: 0,
        peHundredths: null,
        pbHundredths: null,
        peCategoryHundredths: null,
        pbCategoryHundredths: null,
        topHoldings: [],
        sectorWeights: [],
      },
    };

    const fetchInstrumentSummary = vi
      .fn<MarketDataProvider["fetchInstrumentSummary"]>()
      .mockResolvedValueOnce(fakeSummary)
      .mockRejectedValueOnce(
        new ExternalMarketDataError(
          "MARKET_DATA_RATE_LIMITED",
          "Rate limit X-Ray.",
          429,
          { symbol: "BBB.DE" },
        ),
      );

    const existingInstruments = [
      { id: inst1, yahooTicker: "AAA.DE" },
      { id: inst2, yahooTicker: "BBB.DE" },
      { id: inst3, yahooTicker: "CCC.DE" },
    ];

    const useCase = new RefreshInstrumentXRayBatchUseCase({
      clock: FIXED_CLOCK,
      marketDataProvider: { fetchInstrumentSummary },
      analysisInstruments: {
        findAll: vi.fn().mockResolvedValue(existingInstruments),
      },
      watchlistInstruments: {
        findAll: vi.fn().mockResolvedValue([]),
      },
      unitOfWork: {
        run: async (cb) =>
          cb({
            analysisInstruments: {
              findAll: vi.fn().mockResolvedValue(existingInstruments),
              update: vi.fn().mockResolvedValue(undefined),
            },
            watchlistInstruments: {
              findAll: vi.fn().mockResolvedValue([]),
              update: vi.fn().mockResolvedValue(undefined),
            },
            instrumentXraySnapshots: {
              findByScopeAndInstrumentIds: vi.fn().mockResolvedValue([]),
              upsert: vi.fn().mockResolvedValue(undefined),
            },
          }),
      },
    });

    const result = await useCase.execute("local-user", {
      scope: "analysis",
      saveYahooTickers: false,
      items: [
        { instrumentId: inst1, yahooTicker: "AAA.DE" },
        { instrumentId: inst2, yahooTicker: "BBB.DE" },
        { instrumentId: inst3, yahooTicker: "CCC.DE" },
      ],
    });

    expect(fetchInstrumentSummary).toHaveBeenCalledTimes(2);
    expect(result.refreshedCount).toBe(1);
    expect(result.errorCount).toBe(2);
    expect(result.results[2]?.status).toBe("error");
    expect(result.results[2]?.errorMessage).toBe("Rate limit X-Ray.");
  });

  it("impone MAX_SUGGEST_TICKERS=50 y corta ante MARKET_DATA_RATE_LIMITED en SuggestMonthlyCloseValuationsUseCase", async () => {
    expect(MAX_SUGGEST_TICKERS).toBe(50);

    const vehicles = Array.from({ length: 55 }, (_, i) =>
      createVehicle({
        id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
        userId: "local-user",
        name: `Fondo ${String(i + 1).padStart(2, "0")}`,
        yahooTicker: `T${i + 1}.DE`,
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2025-01",
        infoUnits: "10",
        nowIso: "2025-01-01T00:00:00.000Z",
      }),
    );

    const fetchDailySeries = vi
      .fn<MarketDataProvider["fetchDailySeries"]>()
      .mockImplementation(async (q) => makeEurSeries(q.symbol, "120"));

    const useCase = new SuggestMonthlyCloseValuationsUseCase({
      clock: FIXED_CLOCK,
      vehicleRepository: {
        findAll: vi.fn().mockResolvedValue(vehicles),
      },
      valuationRepository: {
        findAll: vi.fn().mockResolvedValue([]),
      },
      marketDataProvider: { fetchDailySeries },
    });

    const response = await useCase.execute("local-user", {
      yearMonth: "2026-02",
    });

    expect(fetchDailySeries).toHaveBeenCalledTimes(MAX_SUGGEST_TICKERS);
    expect(response.eligibleCount).toBe(MAX_SUGGEST_TICKERS);
    expect(response.excludedCount).toBe(5);
    expect(response.excluded.every((e) => e.reason === "provider_error")).toBe(
      true,
    );
  });

  it("aísla el overflow numérico de un vehículo en MonthlyCloseValuationSuggester sin tumbar el resto del lote", () => {
    const response = MonthlyCloseValuationSuggester.buildResponse({
      yearMonth: "2026-02",
      isPartialMonth: false,
      fromDate: "2026-02-01",
      toDate: "2026-02-28",
      vehicles: [
        {
          vehicleId: "11111111-1111-4111-8111-111111111111",
          vehicleName: "Fondo Normal",
          institution: "MyInvestor",
          yahooTicker: "OK.DE",
          infoUnits: "10",
          previousValueCents: 100_000,
        },
        {
          vehicleId: "22222222-2222-4222-8222-222222222222",
          vehicleName: "Fondo Overflow",
          institution: "MyInvestor",
          yahooTicker: "HUGE.DE",
          infoUnits: "999999999999999",
          previousValueCents: 100_000,
        },
      ],
      outcomesByTicker: new Map([
        ["OK.DE", { ok: true, series: makeEurSeries("OK.DE", "125") }],
        [
          "HUGE.DE",
          { ok: true, series: makeEurSeries("HUGE.DE", "999999999") },
        ],
      ]),
    });

    expect(response.eligibleCount).toBe(1);
    expect(response.suggestions[0]?.yahooTicker).toBe("OK.DE");
    expect(response.excludedCount).toBe(1);
    expect(response.excluded[0]?.yahooTicker).toBe("HUGE.DE");
    expect(response.excluded[0]?.reason).toBe("provider_error");
  });
});
