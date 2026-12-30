import { describe, expect, it } from "vitest";
import {
  BackupFileSchema,
  BackupFileV6Schema,
  BackupFileV10Schema,
} from "@/shared/contracts/backup.contract";
import {
  DividendEventSchema,
  GetInstrumentDividendsResponseSchema,
  RefreshInstrumentDividendsInputSchema,
  SplitEventSchema,
} from "@/shared/contracts/dividends.contract";
import {
  MonthlyCloseSuggestionExclusionReasonSchema,
  ProfileEnrichFieldKeySchema,
  ProfileEnrichFieldStatusSchema,
  XRayBlockSourceSchema,
  XRayCompositionOriginSchema,
  XRayCoverageStatusSchema,
  XRayHoldingSourceSchema,
  XRayOverlapModeSchema,
  XRayPairOverlapLevelSchema,
  XRaySectorSchema,
  XRaySnapshotScopeSchema,
} from "@/shared/contracts/enums.contract";
import {
  PreviewWatchlistYahooProfileInputSchema,
  PreviewWatchlistYahooProfileResponseSchema,
} from "@/shared/contracts/profile-enrichment.contract";
import { DataCountsSchema } from "@/shared/contracts/settings.contract";
import {
  CreateWatchlistInstrumentInputSchema,
  UpdateWatchlistInstrumentInputSchema,
  WatchlistInstrumentDtoSchema,
} from "@/shared/contracts/watchlist.contract";
import {
  InstrumentXRaySnapshotDtoSchema,
  KnownXRayHoldingDtoSchema,
  MAX_XRAY_HOLDINGS,
  MAX_XRAY_OVERLAP_COMBINED_HOLDINGS,
  PreviewYahooXRayInputSchema,
  RefreshInstrumentXRayBatchInputSchema,
  RefreshInstrumentXRayInputSchema,
  SaveManualXRayCompositionInputSchema,
  XRayOverlapQuerySchema,
  XRayOverlapResponseSchema,
} from "@/shared/contracts/xray.contract";

const INST_ID = "11111111-1111-4111-8111-111111111111";
const SNAP_ID = "22222222-2222-4222-8222-222222222222";
const ISO_NOW = "2026-11-15T10:00:00.000Z";

describe("Spec 19 — Enums, Contratos modulares y Backup v6", () => {
  it("valida los 7 enums cerrados de Spec 19", () => {
    expect(XRayCoverageStatusSchema.options).toEqual([
      "full",
      "partial",
      "unavailable",
    ]);
    expect(XRaySectorSchema.options).toHaveLength(11);
    expect(XRayOverlapModeSchema.options).toEqual([
      "portfolio_weighted",
      "equal",
    ]);
    expect(XRayPairOverlapLevelSchema.options).toEqual([
      "high",
      "medium",
      "low",
    ]);
    expect(ProfileEnrichFieldKeySchema.options).toEqual([
      "assetManager",
      "category",
      "terBps",
      "aum",
      "dividendYieldBps",
      "description",
    ]);
    expect(ProfileEnrichFieldStatusSchema.options).toEqual([
      "new",
      "conflict",
      "unchanged",
      "unavailable",
    ]);
    expect(MonthlyCloseSuggestionExclusionReasonSchema.options).toEqual([
      "missing_yahoo_ticker",
      "missing_info_units",
      "non_eur_currency",
      "no_market_data",
      "provider_error",
    ]);
  });

  it("amplía watchlist.contract.ts con category, aumMillions, aumCurrency y dividendYieldBps", () => {
    const created = CreateWatchlistInstrumentInputSchema.parse({
      name: "Vanguard FTSE All-World",
      type: "etf",
      category: "  Renta Variable Global  ",
      aumMillions: 29450,
      aumCurrency: " eur ",
      dividendYieldBps: 165,
    });
    expect(created.category).toBe("Renta Variable Global");
    expect(created.aumMillions).toBe(29450);
    expect(created.aumCurrency).toBe("EUR");
    expect(created.dividendYieldBps).toBe(165);

    const defaults = CreateWatchlistInstrumentInputSchema.parse({
      name: "Fondo Básico",
      type: "fund",
    });
    expect(defaults.category).toBeNull();
    expect(defaults.aumMillions).toBeNull();
    expect(defaults.aumCurrency).toBeNull();
    expect(defaults.dividendYieldBps).toBeNull();

    const updated = UpdateWatchlistInstrumentInputSchema.parse({
      aumMillions: 31000,
      aumCurrency: "usd",
      dividendYieldBps: 0,
    });
    expect(updated.aumMillions).toBe(31000);
    expect(updated.aumCurrency).toBe("USD");
    expect(updated.dividendYieldBps).toBe(0);

    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Inválido",
        type: "etf",
        aumMillions: -1,
      }).success,
    ).toBe(false);

    expect(
      CreateWatchlistInstrumentInputSchema.safeParse({
        name: "Inválido",
        type: "etf",
        dividendYieldBps: 100_001,
      }).success,
    ).toBe(false);

    const dto = WatchlistInstrumentDtoSchema.parse({
      id: INST_ID,
      name: "VWCE",
      isin: "IE00BK5BQT80",
      ticker: "VWCE",
      yahooTicker: "VWCE.DE",
      morningstarId: null,
      type: "etf",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      terBps: 22,
      benchmarkInstrumentId: null,
      benchmarkInstrumentName: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      inPortfolio: false,
      matchedVehicleId: null,
      matchedVehicleName: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: null,
      notes: null,
      links: [],
      tags: [],
      annualYearsCount: 0,
      monthlyRecordsCount: 0,
      firstYear: null,
      lastYear: null,
      createdAt: ISO_NOW,
      updatedAt: ISO_NOW,
    });
    expect(dto.aumMillions).toBe(29450);
  });

  it("valida xray.contract.ts (snapshot, refresh, batch 1..25 y overlap)", () => {
    const snap = InstrumentXRaySnapshotDtoSchema.parse({
      id: SNAP_ID,
      scope: "analysis",
      instrumentId: INST_ID,
      targetId: INST_ID,
      yahooTicker: "VWCE.DE",
      coverageStatus: "full",
      assetAllocation: {
        stockBps: 9840,
        bondBps: 0,
        cashBps: 120,
        otherBps: 40,
      },
      assetAllocationSource: "yahoo",
      valuation: {
        peHundredths: 2145,
        pbHundredths: 320,
        peCategoryHundredths: 2010,
        pbCategoryHundredths: 295,
      },
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 425 }],
      sectorWeights: [{ sector: "technology", weightBps: 2450 }],
      sectorWeightsSource: "yahoo",
      compositionOrigin: "yahoo",
      totalHoldingsWeightBps: 425,
      hasWeightOverflow: false,
      fetchedAt: ISO_NOW,
      updatedAt: ISO_NOW,
    });
    expect(snap.coverageStatus).toBe("full");
    expect(snap.topHoldings[0]?.source).toBe("yahoo");
    expect(MAX_XRAY_HOLDINGS).toBe(50);
    expect(MAX_XRAY_OVERLAP_COMBINED_HOLDINGS).toBe(50);
    expect(XRaySnapshotScopeSchema.options).toEqual([
      "vehicle",
      "analysis",
      "watchlist",
    ]);
    expect(XRayHoldingSourceSchema.options).toEqual([
      "yahoo",
      "manual",
      "manual_override",
    ]);
    expect(XRayBlockSourceSchema.options).toEqual(["yahoo", "manual"]);
    expect(XRayCompositionOriginSchema.options).toEqual([
      "empty",
      "yahoo",
      "manual",
      "hybrid",
    ]);
    expect(
      SaveManualXRayCompositionInputSchema.parse({
        topHoldings: [{ symbol: "asml", name: "ASML", weightBps: 250 }],
      }).topHoldings[0],
    ).toEqual({
      symbol: "ASML",
      name: "ASML",
      weightBps: 250,
      source: "manual",
      yahooWeightBps: null,
    });
    expect(
      PreviewYahooXRayInputSchema.parse({ yahooTicker: "vwce.de" }).yahooTicker,
    ).toBe("VWCE.DE");
    expect(
      KnownXRayHoldingDtoSchema.parse({
        symbol: "AAPL",
        name: "Apple Inc.",
        instrumentsCount: 2,
      }).instrumentsCount,
    ).toBe(2);

    expect(
      RefreshInstrumentXRayInputSchema.parse({
        scope: "watchlist",
        instrumentId: INST_ID,
        yahooTicker: "vwce.de",
      }),
    ).toMatchObject({
      yahooTicker: "VWCE.DE",
      saveYahooTicker: true,
      resetManual: false,
    });

    expect(
      RefreshInstrumentXRayBatchInputSchema.safeParse({
        scope: "analysis",
        items: [],
      }).success,
    ).toBe(false);

    expect(
      XRayOverlapQuerySchema.parse({
        mode: "equal",
        instrumentIds: `${INST_ID},${SNAP_ID}`,
      }),
    ).toEqual({
      mode: "equal",
      instrumentIds: [INST_ID, SNAP_ID],
    });

    const overlap = XRayOverlapResponseSchema.parse({
      scope: "analysis",
      mode: "portfolio_weighted",
      coverageBps: 7500,
      totalPortfolioValueCents: 1_000_000,
      coveredPortfolioValueCents: 750_000,
      coveredInstruments: [
        {
          instrumentId: INST_ID,
          vehicleId: SNAP_ID,
          instrumentName: "VWCE",
          yahooTicker: "VWCE.DE",
          coverageStatus: "full",
          compositionOrigin: "hybrid",
          holdingsCount: 12,
          hasWeightOverflow: false,
          weightBps: 10000,
          portfolioValueCents: 750_000,
          fetchedAt: ISO_NOW,
          updatedAt: ISO_NOW,
        },
      ],
      excludedInstruments: [
        {
          instrumentId: SNAP_ID,
          vehicleId: null,
          instrumentName: "Fondo sin cobertura",
          yahooTicker: null,
          reason: "no_snapshot",
          portfolioValueCents: null,
        },
      ],
      overlappingCompaniesCount: 0,
      top5CombinedWeightBps: 425,
      totalHoldingsCount: 1,
      holdings: [
        {
          canonicalKey: "AAPL",
          symbol: "AAPL",
          name: "Apple Inc.",
          instrumentsCount: 1,
          combinedWeightBps: 425,
          breakdown: [
            {
              instrumentId: INST_ID,
              instrumentName: "VWCE",
              yahooTicker: "VWCE.DE",
              instrumentWeightBps: 425,
              source: "manual_override",
            },
          ],
        },
      ],
      aggregatedSectors: [],
      pairOverlaps: [],
    });
    expect(overlap.coverageBps).toBe(7500);
    expect(overlap.totalHoldingsCount).toBe(1);
  });

  it("valida dividends.contract.ts y profile-enrichment.contract.ts", () => {
    expect(
      DividendEventSchema.parse({ date: "2025-06-18", amount: "0.582" }),
    ).toEqual({ date: "2025-06-18", amount: "0.582" });
    expect(
      SplitEventSchema.parse({
        date: "2022-06-06",
        numerator: 2,
        denominator: 1,
        splitRatio: "2:1",
      }),
    ).toBeDefined();

    expect(
      RefreshInstrumentDividendsInputSchema.safeParse({
        scope: "analysis",
        instrumentId: INST_ID,
        yahooTicker: "VUSA.AS",
        fromDate: "2025-01-01",
        toDate: "2024-01-01",
      }).success,
    ).toBe(false);

    expect(
      GetInstrumentDividendsResponseSchema.parse({
        scope: "analysis",
        instrumentId: INST_ID,
        instrumentName: "Vanguard S&P 500 Dist",
        yahooTicker: "VUSA.AS",
        hasSnapshot: false,
        fetchedAt: null,
        fromDate: null,
        toDate: null,
        currency: null,
        isNonEurCurrency: false,
        summary: {
          lastFullYear: null,
          cagr5yBps: null,
          cagrFromYear: null,
          cagrToYear: null,
          totalPaymentsCount: 0,
          splitsCount: 0,
          firstEventYear: null,
        },
        annualRows: [],
        splits: [],
      }).hasSnapshot,
    ).toBe(false);

    const previewIn = PreviewWatchlistYahooProfileInputSchema.parse({
      yahooTicker: "vwce.de",
      currentValues: {
        assetManager: "Vanguard",
        category: null,
        terBps: 22,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        description: null,
      },
    });
    expect(previewIn.yahooTicker).toBe("VWCE.DE");

    const previewOut = PreviewWatchlistYahooProfileResponseSchema.parse({
      yahooTicker: "VWCE.DE",
      shortName: "Vanguard FTSE All-World",
      currency: "EUR",
      availableCount: 5,
      totalCount: 6,
      fields: [
        {
          key: "assetManager",
          label: "Gestora",
          currentDisplay: "Vanguard",
          yahooDisplay: "Vanguard",
          status: "unchanged",
          selectable: false,
          defaultSelected: false,
        },
      ],
      proposedPatch: {
        assetManager: "Vanguard",
        category: "Renta Variable Global",
        terBps: 22,
        aumMillions: 29450,
        aumCurrency: "EUR",
        dividendYieldBps: 165,
        description: "ETF global",
      },
    });
    expect(previewOut.totalCount).toBe(6);
  });

  it("valida DataCountsSchema con snapshots y BackupFileV6Schema + unión discriminada v1..v6", () => {
    const counts = DataCountsSchema.parse({
      accounts: 1,
      monthlyFlows: 2,
      vehicles: 1,
      valuations: 2,
      transactions: 1,
      goals: 0,
      analysisInstruments: 1,
      instrumentAnnualReturns: 1,
      instrumentMonthlyReturns: 0,
      watchlistInstruments: 1,
      watchlistLinks: 0,
      watchlistTags: 0,
      watchlistAnnualReturns: 0,
      watchlistMonthlyReturns: 0,
      bucketTargets: 0,
      instrumentXraySnapshots: 2,
      instrumentDividendSnapshots: 1,
      stressTestAssumptions: 0,
      stressTestCustomCrises: 0,
      catalogOptions: 0,
      retirementScenarios: 0,
      marketFundSheets: 0,
      marketFundMonthlyQuotes: 0,
    });
    expect(counts.instrumentXraySnapshots).toBe(2);

    const v6 = BackupFileV6Schema.parse({
      schemaVersion: 6,
      exportedAt: ISO_NOW,
      appVersion: "1.0.0",
      data: {
        settings: {
          currency: "EUR",
          anomalyThresholdPct: 25,
          anomalyAlertsEnabled: true,
        },
        accounts: [],
        monthlyFlows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        goals: [],
        analysisInstruments: [],
        instrumentAnnualReturns: [],
        instrumentMonthlyReturns: [],
        watchlistInstruments: [],
        watchlistLinks: [],
        watchlistTags: [],
        watchlistAnnualReturns: [],
        watchlistMonthlyReturns: [],
        bucketTargets: [],
        instrumentXraySnapshots: [],
        instrumentDividendSnapshots: [],
      },
    });
    expect(BackupFileSchema.parse(v6).schemaVersion).toBe(6);

    const v10 = BackupFileV10Schema.parse({
      ...v6,
      schemaVersion: 10,
      data: {
        ...v6.data,
        stressTestAssumptions: [],
        stressTestCustomCrises: [],
        catalogOptions: [],
        retirementScenarios: [],
        instrumentXraySnapshots: [
          {
            id: SNAP_ID,
            scope: "vehicle",
            vehicleId: INST_ID,
            analysisInstrumentId: null,
            watchlistInstrumentId: null,
            yahooTicker: null,
            coverageStatus: "partial",
            stockBps: 10000,
            bondBps: null,
            cashBps: null,
            otherBps: null,
            assetAllocationSource: "manual",
            peHundredths: null,
            pbHundredths: null,
            peCategoryHundredths: null,
            pbCategoryHundredths: null,
            topHoldings: [
              {
                symbol: "ASML",
                name: "ASML Holding N.V.",
                weightBps: 10000,
                source: "manual",
                yahooWeightBps: null,
              },
            ],
            sectorWeights: [],
            sectorWeightsSource: "manual",
            fetchedAt: null,
            updatedAt: ISO_NOW,
          },
        ],
      },
    });
    expect(BackupFileSchema.parse(v10).schemaVersion).toBe(10);
  });
});
