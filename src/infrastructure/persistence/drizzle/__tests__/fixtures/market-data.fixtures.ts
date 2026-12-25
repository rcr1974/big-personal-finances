import type {
  ApplyYahooMonthlyBatchRepositories,
  ApplyYahooRangeRepositories,
} from "@/application/use-cases/market-data";
import type { AppContainer } from "@/infrastructure/di/container";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

export const USER_A = "user-s42-a";
export const USER_B = "user-s42-b";

export type MarketDataTestUow = DrizzleUnitOfWork<
  ApplyYahooRangeRepositories & ApplyYahooMonthlyBatchRepositories
>;

export function createMarketDataUow(
  db: AppContainer["db"],
): MarketDataTestUow {
  return new DrizzleUnitOfWork<
    ApplyYahooRangeRepositories & ApplyYahooMonthlyBatchRepositories
  >(db, (tx) => ({
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
  }));
}

export async function createVehicleAndAnalysis(
  container: AppContainer,
  userId: string,
  name: string,
  isin: string,
  yahooTicker: string | null = null,
) {
  const vehicle = await container.useCases.vehicles.create.execute(userId, {
    name,
    isinOrTicker: isin,
    yahooTicker,
    type: "etf",
    institution: "DEGIRO",
    initialValueCents: 100_000,
    startMonth: "2025-01",
  });
  const instrument = await container.useCases.instruments.create.execute(
    userId,
    {
      name,
      isinOrTicker: isin,
      yahooTicker,
      type: "etf",
      linkedVehicleId: vehicle.id,
    },
  );
  return { vehicle, instrument };
}
