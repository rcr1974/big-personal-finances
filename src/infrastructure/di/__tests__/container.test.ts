import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";

const FIXED_CLOCK: Clock = {
  now: () => new Date("2026-06-15T12:00:00.000Z"),
  nowIso: () => "2026-06-15T12:00:00.000Z",
  todayIso: () => "2026-06-15",
  currentYearMonth: () => YearMonth.parse("2026-06"),
};

describe("DI Container (createContainer)", () => {
  let container: AppContainer | null = null;

  afterEach(async () => {
    if (container) {
      await container.close();
      container = null;
    }
  });

  it("ensambla todos los repositorios y casos de uso por bounded context", async () => {
    container = await createContainer({
      databaseUrl: ":memory:",
      clock: FIXED_CLOCK,
      marketDataProvider: new FakeMarketDataProvider(),
    });

    expect(container.clock).toBe(FIXED_CLOCK);
    expect(Object.keys(container.repositories).sort()).toEqual([
      "accounts",
      "analysisInstruments",
      "appSettings",
      "bucketTargets",
      "catalogOptions",
      "goals",
      "instrumentAnnualReturns",
      "instrumentDividendSnapshots",
      "instrumentMonthlyReturns",
      "instrumentXraySnapshots",
      "marketFundMonthlyQuotes",
      "marketFundSheets",
      "monthlyFlows",
      "retirementScenarios",
      "stressTestAssumptions",
      "stressTestCustomCrises",
      "transactions",
      "valuations",
      "vehicles",
      "watchlistAnnualReturns",
      "watchlistInstruments",
      "watchlistLinks",
      "watchlistMonthlyReturns",
      "watchlistTags",
    ]);

    expect(Object.keys(container.useCases).sort()).toEqual([
      "accounts",
      "backup",
      "buckets",
      "dashboard",
      "goals",
      "instruments",
      "marketData",
      "monthlyClose",
      "monthlyFlows",
      "portfolio",
      "reports",
      "retirement",
      "settings",
      "stressTest",
      "transactions",
      "valuations",
      "vehicles",
      "watchlist",
    ]);

    for (const group of Object.values(container.useCases)) {
      for (const useCase of Object.values(group)) {
        expect(useCase).toBeDefined();
      }
    }
  });
});
