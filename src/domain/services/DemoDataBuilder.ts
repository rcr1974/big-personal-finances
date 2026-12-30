import type { Account } from "@/domain/entities/Account";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import {
  createDefaultAppSettings,
  type AppSettings,
} from "@/domain/entities/AppSettings";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import {
  createCatalogOption,
  type CatalogOption,
} from "@/domain/entities/CatalogOption";
import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type { InstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { RetirementScenario } from "@/domain/entities/RetirementScenario";
import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type { Clock } from "@/domain/ports/Clock";
import { ALL_DEFAULT_CATALOG_OPTION_SEEDS } from "./CatalogOptionSeed";
import { buildDemoAccountsAndFlows } from "./demo-data/accounts-flows.demo";
import { buildDemoBucketTargets } from "./demo-data/buckets.demo";
import { createDemoContext } from "./demo-data/deterministic-ids";
import { buildDemoEnrichmentData } from "./demo-data/enrichment.demo";
import { buildDemoAnalysisData } from "./demo-data/instruments.demo";
import { buildDemoMarketFundSheets } from "./demo-data/market-fund-sheet.demo";
import { buildDemoPortfolioAndGoals } from "./demo-data/portfolio-goals.demo";
import { buildDemoRetirementScenarios } from "./demo-data/retirement.demo";
import { buildDemoStressTestData } from "./demo-data/stress-test.demo";
import { buildDemoWatchlistData } from "./demo-data/watchlist.demo";

export interface DemoDataSet {
  readonly settings: AppSettings;
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly monthlyFlows: readonly MonthlyFlow[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly goals: readonly AnnualGoal[];
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly instrumentAnnualReturns: readonly InstrumentAnnualReturn[];
  readonly instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[];
  readonly watchlistInstruments: readonly WatchlistInstrument[];
  readonly watchlistLinks: readonly WatchlistLink[];
  readonly watchlistTags: readonly WatchlistTag[];
  readonly watchlistAnnualReturns: readonly WatchlistAnnualReturn[];
  readonly watchlistMonthlyReturns: readonly WatchlistMonthlyReturn[];
  readonly bucketTargets: readonly BucketTarget[];
  readonly instrumentXraySnapshots: readonly InstrumentXRaySnapshot[];
  readonly instrumentDividendSnapshots: readonly InstrumentDividendSnapshot[];
  readonly stressTestAssumptions: readonly StressTestAssumption[];
  readonly stressTestCustomCrises: readonly CustomStressCrisis[];
  readonly catalogOptions: readonly CatalogOption[];
  readonly retirementScenarios: readonly RetirementScenario[];
  readonly marketFundSheets: readonly MarketFundSheet[];
  readonly marketFundMonthlyQuotes: readonly MarketFundMonthlyQuote[];
}

export class DemoDataBuilder {
  static build(userId: string, clock: Clock): DemoDataSet {
    const ctx = createDemoContext(userId, clock);
    const settings = createDefaultAppSettings(ctx.userId, ctx.nowIso);
    const catalogOptions = ALL_DEFAULT_CATALOG_OPTION_SEEDS.map((spec) =>
      createCatalogOption({
        id: ctx.id(`catalog:${spec.catalogType}:${spec.key}`),
        userId: ctx.userId,
        catalogType: spec.catalogType,
        key: spec.key,
        label: spec.label,
        shortLabel: spec.shortLabel,
        sortOrder: spec.sortOrder,
        isSystem: true,
        isActive: true,
        nowIso: ctx.nowIso,
      }),
    );

    const { accounts, accountRefs, monthlyFlows } =
      buildDemoAccountsAndFlows(ctx);
    const { vehicles, vehicleRefs, valuations, transactions, goals } =
      buildDemoPortfolioAndGoals(ctx, accountRefs);
    const {
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
    } = buildDemoAnalysisData(ctx, vehicleRefs);
    const {
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
    } = buildDemoWatchlistData(ctx);
    const bucketTargets = buildDemoBucketTargets(ctx);
    const { instrumentXraySnapshots, instrumentDividendSnapshots } =
      buildDemoEnrichmentData({
        ctx,
        vehicleRefs,
        analysisInstruments,
        watchlistInstruments,
      });
    const { stressTestAssumptions, stressTestCustomCrises } =
      buildDemoStressTestData({ ctx, vehicleRefs });
    const retirementScenarios = buildDemoRetirementScenarios(ctx);
    const { marketFundSheets, marketFundMonthlyQuotes } =
      buildDemoMarketFundSheets(ctx);

    return {
      settings,
      accounts,
      vehicles,
      monthlyFlows,
      valuations,
      transactions,
      goals,
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
      bucketTargets,
      instrumentXraySnapshots,
      instrumentDividendSnapshots,
      stressTestAssumptions,
      stressTestCustomCrises,
      catalogOptions,
      retirementScenarios,
      marketFundSheets,
      marketFundMonthlyQuotes,
    };
  }
}
