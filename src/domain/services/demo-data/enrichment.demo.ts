import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import {
  createInstrumentDividendSnapshot,
  type InstrumentDividendSnapshot,
} from "@/domain/entities/InstrumentDividendSnapshot";
import {
  createInstrumentXRaySnapshot,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { DemoBuildContext } from "./deterministic-ids";
import type { DemoVehicleRefs } from "./portfolio-goals.demo";

export interface DemoEnrichmentDataResult {
  readonly instrumentXraySnapshots: readonly InstrumentXRaySnapshot[];
  readonly instrumentDividendSnapshots: readonly InstrumentDividendSnapshot[];
}

const WORLD_ETF_HOLDINGS_HYBRID = [
  { symbol: "AAPL", name: "Apple Inc.", weightBps: 480, source: "yahoo" },
  {
    symbol: "MSFT",
    name: "Microsoft Corp.",
    weightBps: 460,
    source: "manual_override",
    yahooWeightBps: 440,
  },
  { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 430, source: "yahoo" },
  { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 270, source: "yahoo" },
  { symbol: "META", name: "Meta Platforms Inc.", weightBps: 185, source: "yahoo" },
  { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 150, source: "yahoo" },
  { symbol: "AVGO", name: "Broadcom Inc.", weightBps: 132, source: "yahoo" },
  { symbol: "TSLA", name: "Tesla Inc.", weightBps: 120, source: "yahoo" },
  { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 115, source: "manual" },
  { symbol: "NOVO-B.CO", name: "Novo Nordisk A/S", weightBps: 108, source: "manual" },
  { symbol: "BRK-B", name: "Berkshire Hathaway Inc.", weightBps: 98, source: "yahoo" },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", weightBps: 95, source: "yahoo" },
] as const;

const UCITS_FUND_MANUAL_HOLDINGS = [
  { symbol: "AAPL", name: "Apple Inc.", weightBps: 465, source: "manual" },
  { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 425, source: "manual" },
  { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 410, source: "manual" },
  { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 255, source: "manual" },
  { symbol: "ASML", name: "ASML Holding N.V.", weightBps: 125, source: "manual" },
  { symbol: "NOVO-B.CO", name: "Novo Nordisk A/S", weightBps: 110, source: "manual" },
] as const;

const WORLD_SECTORS = [
  { sector: "technology", weightBps: 2680 },
  { sector: "financial_services", weightBps: 1540 },
  { sector: "healthcare", weightBps: 1180 },
  { sector: "industrials", weightBps: 1090 },
  { sector: "consumer_cyclical", weightBps: 1020 },
  { sector: "communication_services", weightBps: 780 },
  { sector: "consumer_defensive", weightBps: 630 },
  { sector: "energy", weightBps: 390 },
  { sector: "basic_materials", weightBps: 310 },
  { sector: "utilities", weightBps: 210 },
  { sector: "realestate", weightBps: 170 },
] as const;

const SP500_ETF_HOLDINGS = [
  { symbol: "AAPL", name: "Apple Inc.", weightBps: 710 },
  { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 650 },
  { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 620 },
  { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 380 },
  { symbol: "META", name: "Meta Platforms Inc.", weightBps: 255 },
  { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 210 },
  { symbol: "AVGO", name: "Broadcom Inc.", weightBps: 185 },
  { symbol: "TSLA", name: "Tesla Inc.", weightBps: 170 },
  { symbol: "BRK-B", name: "Berkshire Hathaway Inc.", weightBps: 165 },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", weightBps: 145 },
] as const;

const SP500_SECTORS = [
  { sector: "technology", weightBps: 3180 },
  { sector: "financial_services", weightBps: 1320 },
  { sector: "healthcare", weightBps: 1150 },
  { sector: "consumer_cyclical", weightBps: 1040 },
  { sector: "communication_services", weightBps: 890 },
  { sector: "industrials", weightBps: 850 },
  { sector: "consumer_defensive", weightBps: 590 },
  { sector: "energy", weightBps: 350 },
  { sector: "utilities", weightBps: 240 },
  { sector: "realestate", weightBps: 210 },
  { sector: "basic_materials", weightBps: 180 },
] as const;

const QUALITY_FUND_HOLDINGS = [
  { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 840 },
  { symbol: "META", name: "Meta Platforms Inc.", weightBps: 710 },
  { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 540 },
  { symbol: "NVO", name: "Novo Nordisk A/S", weightBps: 690 },
  { symbol: "SYK", name: "Stryker Corp.", weightBps: 580 },
  { symbol: "OR.PA", name: "L'Oreal S.A.", weightBps: 520 },
  { symbol: "V", name: "Visa Inc.", weightBps: 495 },
  { symbol: "PM", name: "Philip Morris International", weightBps: 460 },
  { symbol: "IDXX", name: "IDEXX Laboratories Inc.", weightBps: 420 },
  { symbol: "ADP", name: "Automatic Data Processing", weightBps: 390 },
] as const;

const QUALITY_SECTORS = [
  { sector: "healthcare", weightBps: 2840 },
  { sector: "consumer_defensive", weightBps: 2460 },
  { sector: "technology", weightBps: 1920 },
  { sector: "communication_services", weightBps: 1250 },
  { sector: "financial_services", weightBps: 880 },
  { sector: "industrials", weightBps: 650 },
] as const;

const SAMPLE_DIVIDENDS_EUR = [
  { date: "2020-03-19", amount: "0.235" },
  { date: "2020-06-18", amount: "0.242" },
  { date: "2020-09-17", amount: "0.238" },
  { date: "2020-12-17", amount: "0.245" },
  { date: "2021-03-18", amount: "0.248" },
  { date: "2021-06-17", amount: "0.256" },
  { date: "2021-09-16", amount: "0.262" },
  { date: "2021-12-16", amount: "0.274" },
  { date: "2022-03-17", amount: "0.275" },
  { date: "2022-06-16", amount: "0.289" },
  { date: "2022-09-15", amount: "0.295" },
  { date: "2022-12-15", amount: "0.301" },
  { date: "2023-03-16", amount: "0.298" },
  { date: "2023-06-15", amount: "0.312" },
  { date: "2023-09-14", amount: "0.318" },
  { date: "2023-12-14", amount: "0.324" },
  { date: "2024-03-14", amount: "0.325" },
  { date: "2024-06-13", amount: "0.338" },
  { date: "2024-09-12", amount: "0.342" },
  { date: "2024-12-12", amount: "0.355" },
  { date: "2025-03-20", amount: "0.348" },
  { date: "2025-06-19", amount: "0.362" },
  { date: "2025-09-18", amount: "0.371" },
  { date: "2025-12-18", amount: "0.389" },
  { date: "2026-03-19", amount: "0.375" },
  { date: "2026-06-18", amount: "0.391" },
  { date: "2026-09-17", amount: "0.402" },
] as const;

const SAMPLE_SPLITS = [
  { date: "2022-06-06", numerator: 2, denominator: 1, splitRatio: "2:1" },
] as const;

function buildPortfolioAndAnalysisDemoSnapshots(
  ctx: DemoBuildContext,
  vehicleRefs: DemoVehicleRefs,
  analysisInstruments: readonly AnalysisInstrument[],
): DemoEnrichmentDataResult {
  const { userId, nowIso, id } = ctx;
  const aiEtf = analysisInstruments.find((item) => item.type === "etf");
  const xray: InstrumentXRaySnapshot[] = [
    // ETF híbrido en scope="vehicle" (Top 10 Yahoo + 1 override + 2 manuales)
    createInstrumentXRaySnapshot({
      id: id("demo:xray:vehicle:etf"),
      userId,
      scope: "vehicle",
      vehicleId: vehicleRefs.etf.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: "IWDA.AS",
      coverageStatus: "full",
      stockBps: 9910,
      bondBps: 0,
      cashBps: 70,
      otherBps: 20,
      assetAllocationSource: "yahoo",
      peHundredths: 2230,
      pbHundredths: 345,
      peCategoryHundredths: 2050,
      pbCategoryHundredths: 300,
      topHoldings: WORLD_ETF_HOLDINGS_HYBRID,
      sectorWeights: WORLD_SECTORS,
      sectorWeightsSource: "yahoo",
      fetchedAt: nowIso,
      updatedAt: nowIso,
    }),
    // Fondo UCITS europeo 100 % manual (posiciones + sectores + reparto manuales)
    createInstrumentXRaySnapshot({
      id: id("demo:xray:vehicle:fund"),
      userId,
      scope: "vehicle",
      vehicleId: vehicleRefs.fund.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: vehicleRefs.fund.yahooTicker,
      coverageStatus: "full",
      stockBps: 9880,
      bondBps: 0,
      cashBps: 100,
      otherBps: 20,
      assetAllocationSource: "manual",
      peHundredths: null,
      pbHundredths: null,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
      topHoldings: UCITS_FUND_MANUAL_HOLDINGS,
      sectorWeights: WORLD_SECTORS.slice(0, 6),
      sectorWeightsSource: "manual",
      fetchedAt: null,
      updatedAt: nowIso,
    }),
    // Acción directa 100 % este valor
    createInstrumentXRaySnapshot({
      id: id("demo:xray:vehicle:stock"),
      userId,
      scope: "vehicle",
      vehicleId: vehicleRefs.stock.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: vehicleRefs.stock.yahooTicker,
      coverageStatus: "full",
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
          symbol: "ITX.MC",
          name: "Inditex S.A.",
          weightBps: 10000,
          source: "manual",
        },
      ],
      sectorWeights: [{ sector: "consumer_cyclical", weightBps: 10000 }],
      sectorWeightsSource: "manual",
      fetchedAt: null,
      updatedAt: nowIso,
    }),
  ];
  const dividends: InstrumentDividendSnapshot[] = [];

  if (aiEtf !== undefined) {
    dividends.push(
      createInstrumentDividendSnapshot({
        id: id("demo:dividends:analysis:etf"),
        userId,
        scope: "analysis",
        analysisInstrumentId: aiEtf.id,
        watchlistInstrumentId: null,
        yahooTicker: "IWDA.AS",
        currency: "EUR",
        fromDate: "2020-01-01",
        toDate: ctx.nowIso.slice(0, 10),
        dividends: SAMPLE_DIVIDENDS_EUR,
        splits: SAMPLE_SPLITS,
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );
  }

  return {
    instrumentXraySnapshots: xray,
    instrumentDividendSnapshots: dividends,
  };
}

function buildWatchlistDemoSnapshots(
  ctx: DemoBuildContext,
  watchlistInstruments: readonly WatchlistInstrument[],
): DemoEnrichmentDataResult {
  const { userId, nowIso, id } = ctx;
  const wlGlobal = watchlistInstruments.find(
    (item) => item.isin === "IE00B03HD191",
  );
  const wlSp500Etf = watchlistInstruments.find(
    (item) => item.isin === "IE00BFMXXD54",
  );
  const wlQuality = watchlistInstruments.find(
    (item) => item.isin === "LU0690375182",
  );
  const xray: InstrumentXRaySnapshot[] = [];
  const dividends: InstrumentDividendSnapshot[] = [];

  if (wlSp500Etf !== undefined) {
    xray.push(
      createInstrumentXRaySnapshot({
        id: id("demo:xray:watchlist:sp500_etf"),
        userId,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wlSp500Etf.id,
        yahooTicker: "VUAA.DE",
        coverageStatus: "full",
        stockBps: 9950,
        bondBps: 0,
        cashBps: 50,
        otherBps: 0,
        peHundredths: 2480,
        pbHundredths: 465,
        peCategoryHundredths: 2350,
        pbCategoryHundredths: 420,
        topHoldings: SP500_ETF_HOLDINGS,
        sectorWeights: SP500_SECTORS,
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );

    dividends.push(
      createInstrumentDividendSnapshot({
        id: id("demo:dividends:watchlist:sp500_etf"),
        userId,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wlSp500Etf.id,
        yahooTicker: "VUAA.DE",
        currency: "EUR",
        fromDate: "2020-01-01",
        toDate: ctx.nowIso.slice(0, 10),
        dividends: SAMPLE_DIVIDENDS_EUR,
        splits: SAMPLE_SPLITS,
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );
  }

  if (wlQuality !== undefined) {
    // Solapa en MSFT, META y GOOGL con VUAA.DE para demostrar solapamiento real en Watchlist
    xray.push(
      createInstrumentXRaySnapshot({
        id: id("demo:xray:watchlist:quality"),
        userId,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wlQuality.id,
        yahooTicker: "0P0000W30A.F",
        coverageStatus: "full",
        stockBps: 9740,
        bondBps: 0,
        cashBps: 260,
        otherBps: 0,
        peHundredths: 2890,
        pbHundredths: 615,
        peCategoryHundredths: 2210,
        pbCategoryHundredths: 380,
        topHoldings: QUALITY_FUND_HOLDINGS,
        sectorWeights: QUALITY_SECTORS,
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );
  }

  if (wlGlobal !== undefined) {
    xray.push(
      createInstrumentXRaySnapshot({
        id: id("demo:xray:watchlist:vanguard_global"),
        userId,
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: wlGlobal.id,
        yahooTicker: "0P00000RQC.F",
        coverageStatus: "partial",
        stockBps: 9880,
        bondBps: 0,
        cashBps: 100,
        otherBps: 20,
        peHundredths: 2180,
        pbHundredths: 332,
        peCategoryHundredths: 2050,
        pbCategoryHundredths: 300,
        topHoldings: [],
        sectorWeights: WORLD_SECTORS.slice(0, 6),
        fetchedAt: nowIso,
        updatedAt: nowIso,
      }),
    );
  }

  return {
    instrumentXraySnapshots: xray,
    instrumentDividendSnapshots: dividends,
  };
}

export function buildDemoEnrichmentData(params: {
  readonly ctx: DemoBuildContext;
  readonly vehicleRefs: DemoVehicleRefs;
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly watchlistInstruments: readonly WatchlistInstrument[];
}): DemoEnrichmentDataResult {
  const analysis = buildPortfolioAndAnalysisDemoSnapshots(
    params.ctx,
    params.vehicleRefs,
    params.analysisInstruments,
  );
  const watchlist = buildWatchlistDemoSnapshots(
    params.ctx,
    params.watchlistInstruments,
  );

  return {
    instrumentXraySnapshots: [
      ...analysis.instrumentXraySnapshots,
      ...watchlist.instrumentXraySnapshots,
    ],
    instrumentDividendSnapshots: [
      ...analysis.instrumentDividendSnapshots,
      ...watchlist.instrumentDividendSnapshots,
    ],
  };
}
