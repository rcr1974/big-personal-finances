import type {
  MarketDividendAndSplitEvents,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import { DEFAULT_MARKET_SHEET_BY_SYMBOL } from "./fake-market-sheet-fixtures";

const DEFAULT_SUMMARIES: readonly MarketInstrumentSummary[] = [
  {
    symbol: "VWCE.DE",
    profile: {
      shortName: "Vanguard FTSE All-World UCITS ETF",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 22,
      aumMillions: 29450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      description:
        "ETF UCITS de réplica física que sigue el índice FTSE All-World cubriendo mercados desarrollados y emergentes.",
    },
    xray: {
      stockBps: 9840,
      bondBps: 0,
      cashBps: 120,
      otherBps: 40,
      peHundredths: 2145,
      pbHundredths: 320,
      peCategoryHundredths: 2010,
      pbCategoryHundredths: 295,
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 425 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 390 },
        { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 375 },
        { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 235 },
        { symbol: "META", name: "Meta Platforms Inc.", weightBps: 160 },
        { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 135 },
        { symbol: "AVGO", name: "Broadcom Inc.", weightBps: 118 },
        { symbol: "TSLA", name: "Tesla Inc.", weightBps: 105 },
        { symbol: "LLY", name: "Eli Lilly and Co.", weightBps: 92 },
        { symbol: "JPM", name: "JPMorgan Chase & Co.", weightBps: 88 },
      ],
      sectorWeights: [
        { sector: "technology", weightBps: 2540 },
        { sector: "financial_services", weightBps: 1620 },
        { sector: "healthcare", weightBps: 1110 },
        { sector: "industrials", weightBps: 1070 },
        { sector: "consumer_cyclical", weightBps: 1040 },
        { sector: "communication_services", weightBps: 790 },
        { sector: "consumer_defensive", weightBps: 620 },
        { sector: "energy", weightBps: 410 },
        { sector: "basic_materials", weightBps: 360 },
        { sector: "utilities", weightBps: 240 },
        { sector: "realestate", weightBps: 200 },
      ],
    },
  },
  {
    symbol: "IWDA.AS",
    profile: {
      shortName: "iShares Core MSCI World UCITS ETF",
      currency: "EUR",
      assetManager: "iShares",
      category: "Renta Variable Global Desarrollada",
      terBps: 20,
      aumMillions: 84200,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      description:
        "ETF UCITS de acumulación que replica el índice MSCI World de gran y mediana capitalización en países desarrollados.",
    },
    xray: {
      stockBps: 9910,
      bondBps: 0,
      cashBps: 70,
      otherBps: 20,
      peHundredths: 2230,
      pbHundredths: 345,
      peCategoryHundredths: 2050,
      pbCategoryHundredths: 300,
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 480 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 440 },
        { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 430 },
        { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 270 },
        { symbol: "META", name: "Meta Platforms Inc.", weightBps: 185 },
        { symbol: "GOOGL", name: "Alphabet Inc. Class A", weightBps: 150 },
        { symbol: "AVGO", name: "Broadcom Inc.", weightBps: 132 },
        { symbol: "TSLA", name: "Tesla Inc.", weightBps: 120 },
        { symbol: "BRK-B", name: "Berkshire Hathaway Inc.", weightBps: 98 },
        { symbol: "JPM", name: "JPMorgan Chase & Co.", weightBps: 95 },
      ],
      sectorWeights: [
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
      ],
    },
  },
  {
    // Fondo UCITS europeo sin desglose X-Ray (degradación elegante)
    symbol: "0P00000RQC.F",
    profile: {
      shortName: "Vanguard Global Stock Index Inv EUR Acc",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      terBps: 18,
      aumMillions: 18900,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      description:
        "Fondo de inversión indexado UCITS domiciliado en Irlanda que replica el MSCI World en clase EUR acumulación.",
    },
    xray: {
      stockBps: null,
      bondBps: null,
      cashBps: null,
      otherBps: null,
      peHundredths: null,
      pbHundredths: null,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
      topHoldings: [],
      sectorWeights: [],
    },
  },
  {
    // ETF con cobertura parcial (sectores + valoración, sin Top 10)
    symbol: "EUNL.DE",
    profile: {
      shortName: "iShares Core MSCI World UCITS ETF (Xetra)",
      currency: "EUR",
      assetManager: "iShares",
      category: "Renta Variable Global Desarrollada",
      terBps: 20,
      aumMillions: 84200,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      description: "Cotización en Xetra del ETF iShares Core MSCI World UCITS.",
    },
    xray: {
      stockBps: 9900,
      bondBps: 0,
      cashBps: 100,
      otherBps: 0,
      peHundredths: 2210,
      pbHundredths: 340,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
      topHoldings: [],
      sectorWeights: [
        { sector: "technology", weightBps: 2650 },
        { sector: "financial_services", weightBps: 1550 },
        { sector: "healthcare", weightBps: 1200 },
      ],
    },
  },
  {
    symbol: "VUSA.AS",
    profile: {
      shortName: "Vanguard S&P 500 UCITS ETF Dist",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Renta Variable EE.UU.",
      terBps: 7,
      aumMillions: 41800,
      aumCurrency: "EUR",
      dividendYieldBps: 132,
      description:
        "ETF UCITS de distribución trimestral que replica el índice S&P 500.",
    },
    xray: {
      stockBps: 9950,
      bondBps: 0,
      cashBps: 50,
      otherBps: 0,
      peHundredths: 2480,
      pbHundredths: 465,
      peCategoryHundredths: 2350,
      pbCategoryHundredths: 420,
      topHoldings: [
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 710 },
        { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 650 },
        { symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 620 },
        { symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 380 },
        { symbol: "META", name: "Meta Platforms Inc.", weightBps: 255 },
      ],
      sectorWeights: [
        { sector: "technology", weightBps: 3150 },
        { sector: "financial_services", weightBps: 1320 },
        { sector: "healthcare", weightBps: 1180 },
      ],
    },
  },
  {
    // Fondo de renta fija europea con calidad crediticia AAA-BBB
    symbol: "0P0000BONO.F",
    profile: {
      shortName: "Vanguard Euro Government Bond Index EUR Acc",
      currency: "EUR",
      assetManager: "Vanguard",
      category: "Renta Fija Deuda Pública EUR",
      terBps: 12,
      aumMillions: 6420,
      aumCurrency: "EUR",
      dividendYieldBps: null,
      description:
        "Fondo UCITS indexado de renta fija soberana en euros con grado de inversión AAA a BBB.",
    },
    xray: {
      stockBps: 0,
      bondBps: 9650,
      cashBps: 350,
      otherBps: 0,
      peHundredths: null,
      pbHundredths: null,
      peCategoryHundredths: null,
      pbCategoryHundredths: null,
      topHoldings: [],
      sectorWeights: [],
    },
  },
];

const DEFAULT_EVENTS: readonly MarketDividendAndSplitEvents[] = [
  {
    meta: {
      symbol: "VUSA.AS",
      shortName: "Vanguard S&P 500 UCITS ETF Dist",
      exchangeName: "AMS",
      currency: "EUR",
    },
    fromDate: "2016-01-01",
    toDate: "2026-12-31",
    dividends: [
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
    ],
    splits: [
      {
        date: "2022-06-06",
        numerator: 2,
        denominator: 1,
        splitRatio: "2:1",
      },
    ],
  },
  {
    meta: {
      symbol: "SPY",
      shortName: "SPDR S&P 500 ETF Trust",
      exchangeName: "PCX",
      currency: "USD",
    },
    fromDate: "2016-01-01",
    toDate: "2026-12-31",
    dividends: [
      { date: "2024-03-15", amount: "1.595" },
      { date: "2024-06-21", amount: "1.759" },
      { date: "2024-09-20", amount: "1.746" },
      { date: "2024-12-20", amount: "1.966" },
      { date: "2025-03-21", amount: "1.695" },
      { date: "2025-06-20", amount: "1.761" },
      { date: "2025-09-19", amount: "1.831" },
      { date: "2025-12-19", amount: "1.992" },
      { date: "2026-03-20", amount: "1.78" },
      { date: "2026-06-19", amount: "1.845" },
    ],
    splits: [],
  },
  {
    meta: {
      symbol: "VWCE.DE",
      shortName: "Vanguard FTSE All-World UCITS ETF",
      exchangeName: "GER",
      currency: "EUR",
    },
    fromDate: "2016-01-01",
    toDate: "2026-12-31",
    dividends: [],
    splits: [],
  },
];

export function buildDefaultSummaryFixtures(): Map<
  string,
  MarketInstrumentSummary
> {
  const map = new Map<string, MarketInstrumentSummary>();
  for (const item of DEFAULT_SUMMARIES) {
    const marketSheet = DEFAULT_MARKET_SHEET_BY_SYMBOL[item.symbol];
    map.set(
      item.symbol,
      marketSheet !== undefined ? { ...item, marketSheet } : item,
    );
  }
  return map;
}

export function buildDefaultEventFixtures(): Map<
  string,
  MarketDividendAndSplitEvents
> {
  const map = new Map<string, MarketDividendAndSplitEvents>();
  for (const item of DEFAULT_EVENTS) {
    map.set(item.meta.symbol, item);
  }
  return map;
}
