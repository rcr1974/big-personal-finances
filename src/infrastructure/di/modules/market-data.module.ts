import {
  PreviewYahooXRayUseCase,
  RefreshInstrumentDividendsUseCase,
  RefreshInstrumentXRayBatchUseCase,
  RefreshInstrumentXRayUseCase,
  type RefreshInstrumentDividendsRepositories,
  type RefreshInstrumentXRayBatchRepositories,
  type RefreshInstrumentXRayRepositories,
} from "@/application/use-cases/enrichment";
import {
  ApplyYahooHistoricalRangeUseCase,
  ApplyYahooMonthlyBatchUseCase,
  GetMarketFundSheetUseCase,
  PreviewWatchlistYahooProfileUseCase,
  PreviewYahooHistoricalRangeUseCase,
  PreviewYahooMonthlyBatchUseCase,
  SearchYahooSymbolsUseCase,
  SyncMarketFundSheetUseCase,
  type ApplyYahooMonthlyBatchRepositories,
  type ApplyYahooRangeRepositories,
  type SyncMarketFundSheetRepositories,
} from "@/application/use-cases/market-data";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAnalysisInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnalysisInstrumentRepository";
import { DrizzleInstrumentAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentAnnualReturnRepository";
import { DrizzleInstrumentDividendSnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentDividendSnapshotRepository";
import { DrizzleInstrumentMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentMonthlyReturnRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleMarketFundMonthlyQuoteRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMarketFundMonthlyQuoteRepository";
import { DrizzleMarketFundSheetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMarketFundSheetRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleWatchlistAnnualReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistAnnualReturnRepository";
import { DrizzleWatchlistInstrumentRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistInstrumentRepository";
import { DrizzleWatchlistMonthlyReturnRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleWatchlistMonthlyReturnRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface MarketDataUseCases {
  readonly previewYahooRange: PreviewYahooHistoricalRangeUseCase;
  readonly applyYahooRange: ApplyYahooHistoricalRangeUseCase;
  readonly previewYahooMonthlyBatch: PreviewYahooMonthlyBatchUseCase;
  readonly applyYahooMonthlyBatch: ApplyYahooMonthlyBatchUseCase;
  readonly searchYahooSymbols: SearchYahooSymbolsUseCase;
  readonly previewWatchlistYahooProfile: PreviewWatchlistYahooProfileUseCase;
  readonly previewYahooXRay: PreviewYahooXRayUseCase;
  readonly refreshInstrumentXRay: RefreshInstrumentXRayUseCase;
  readonly refreshInstrumentXRayBatch: RefreshInstrumentXRayBatchUseCase;
  readonly refreshInstrumentDividends: RefreshInstrumentDividendsUseCase;
  readonly getMarketFundSheet: GetMarketFundSheetUseCase;
  readonly syncMarketFundSheet: SyncMarketFundSheetUseCase;
}

export interface MarketDataModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly marketDataProvider: MarketDataProvider;
  readonly repos: Pick<
    AppRepositories,
    | "vehicles"
    | "analysisInstruments"
    | "instrumentAnnualReturns"
    | "instrumentMonthlyReturns"
    | "watchlistInstruments"
    | "watchlistAnnualReturns"
    | "watchlistMonthlyReturns"
    | "instrumentXraySnapshots"
    | "instrumentDividendSnapshots"
    | "marketFundSheets"
    | "marketFundMonthlyQuotes"
  >;
}

export function createMarketDataModule(
  deps: MarketDataModuleDeps,
): MarketDataUseCases {
  const { db, clock, marketDataProvider, repos } = deps;

  const marketDataUnitOfWork = new DrizzleUnitOfWork<
    ApplyYahooRangeRepositories &
      ApplyYahooMonthlyBatchRepositories &
      RefreshInstrumentXRayRepositories &
      RefreshInstrumentXRayBatchRepositories &
      RefreshInstrumentDividendsRepositories &
      SyncMarketFundSheetRepositories
  >(db, (tx) => ({
    vehicles: new DrizzleVehicleRepository(tx),
    analysisInstruments: new DrizzleAnalysisInstrumentRepository(tx),
    instrumentAnnualReturns: new DrizzleInstrumentAnnualReturnRepository(tx),
    instrumentMonthlyReturns: new DrizzleInstrumentMonthlyReturnRepository(tx),
    watchlistInstruments: new DrizzleWatchlistInstrumentRepository(tx),
    watchlistAnnualReturns: new DrizzleWatchlistAnnualReturnRepository(tx),
    watchlistMonthlyReturns: new DrizzleWatchlistMonthlyReturnRepository(tx),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(tx),
    instrumentDividendSnapshots:
      new DrizzleInstrumentDividendSnapshotRepository(tx),
    marketFundSheets: new DrizzleMarketFundSheetRepository(tx),
    marketFundMonthlyQuotes: new DrizzleMarketFundMonthlyQuoteRepository(tx),
  }));

  return {
    previewYahooRange: new PreviewYahooHistoricalRangeUseCase({
      analysisInstruments: repos.analysisInstruments,
      instrumentAnnualReturns: repos.instrumentAnnualReturns,
      instrumentMonthlyReturns: repos.instrumentMonthlyReturns,
      watchlistInstruments: repos.watchlistInstruments,
      watchlistAnnualReturns: repos.watchlistAnnualReturns,
      watchlistMonthlyReturns: repos.watchlistMonthlyReturns,
      marketDataProvider,
      clock,
    }),
    applyYahooRange: new ApplyYahooHistoricalRangeUseCase(
      marketDataUnitOfWork,
      clock,
    ),
    previewYahooMonthlyBatch: new PreviewYahooMonthlyBatchUseCase({
      analysisInstruments: repos.analysisInstruments,
      instrumentMonthlyReturns: repos.instrumentMonthlyReturns,
      watchlistInstruments: repos.watchlistInstruments,
      watchlistMonthlyReturns: repos.watchlistMonthlyReturns,
      marketDataProvider,
      clock,
    }),
    applyYahooMonthlyBatch: new ApplyYahooMonthlyBatchUseCase(
      marketDataUnitOfWork,
      clock,
    ),
    searchYahooSymbols: new SearchYahooSymbolsUseCase({
      marketDataProvider,
    }),
    previewWatchlistYahooProfile: new PreviewWatchlistYahooProfileUseCase({
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider,
    }),
    previewYahooXRay: new PreviewYahooXRayUseCase({
      marketDataProvider,
      clock,
    }),
    refreshInstrumentXRay: new RefreshInstrumentXRayUseCase({
      unitOfWork: marketDataUnitOfWork,
      vehicles: repos.vehicles,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider,
      clock,
    }),
    refreshInstrumentXRayBatch: new RefreshInstrumentXRayBatchUseCase({
      unitOfWork: marketDataUnitOfWork,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider,
      clock,
    }),
    refreshInstrumentDividends: new RefreshInstrumentDividendsUseCase({
      unitOfWork: marketDataUnitOfWork,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
      marketDataProvider,
      clock,
    }),
    getMarketFundSheet: new GetMarketFundSheetUseCase({
      marketFundSheets: repos.marketFundSheets,
      marketFundMonthlyQuotes: repos.marketFundMonthlyQuotes,
      vehicles: repos.vehicles,
      analysisInstruments: repos.analysisInstruments,
      watchlistInstruments: repos.watchlistInstruments,
    }),
    syncMarketFundSheet: new SyncMarketFundSheetUseCase({
      unitOfWork: marketDataUnitOfWork,
      marketFundSheets: repos.marketFundSheets,
      marketDataProvider,
      clock,
    }),
  };
}
