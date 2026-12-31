import type {
  MarketDailyQuote,
  MarketDailySeries,
  MarketSymbolMeta,
} from "@/domain/ports/MarketDataProvider";
import { trimTrailingDecimalZeros } from "@/shared/formatters";

interface DefaultSeriesSpec {
  readonly meta: MarketSymbolMeta;
  readonly startPriceCents: number;
  readonly pattern: readonly number[];
}

const DEFAULT_SERIES_SPECS: readonly DefaultSeriesSpec[] = [
  {
    meta: {
      symbol: "VWCE.DE",
      shortName: "Vanguard FTSE All-World UCITS ETF",
      exchangeName: "GER",
      currency: "EUR",
    },
    startPriceCents: 9500,
    pattern: [180, 120, -90, 210, 150, -60, 240, 110, -140, 190, 220, 130],
  },
  {
    meta: {
      symbol: "0P00000RQC.F",
      shortName: "Vanguard Global Stock Index Inv EUR Acc",
      exchangeName: "FRA",
      currency: "EUR",
    },
    startPriceCents: 3200,
    pattern: [200, 110, -80, 190, 140, -50, 230, 95, -130, 175, 210, 125],
  },
  {
    meta: {
      symbol: "IWDA.AS",
      shortName: "iShares Core MSCI World UCITS ETF",
      exchangeName: "AMS",
      currency: "EUR",
    },
    startPriceCents: 7100,
    pattern: [195, 115, -85, 205, 145, -55, 235, 105, -135, 185, 215, 120],
  },
  {
    meta: {
      symbol: "^GSPC",
      shortName: "S&P 500",
      exchangeName: "SNP",
      currency: "USD",
    },
    startPriceCents: 420_000,
    pattern: [210, 130, -110, 240, 160, -70, 260, 120, -160, 200, 250, 140],
  },
  {
    meta: {
      symbol: "SPY",
      shortName: "SPDR S&P 500 ETF Trust",
      exchangeName: "PCX",
      currency: "USD",
    },
    startPriceCents: 42_000,
    pattern: [210, 130, -110, 240, 160, -70, 260, 120, -160, 200, 250, 140],
  },
  {
    meta: {
      symbol: "VUSA.AS",
      shortName: "Vanguard S&P 500 UCITS ETF Dist",
      exchangeName: "AMS",
      currency: "EUR",
    },
    startPriceCents: 7200,
    pattern: [200, 125, -100, 230, 150, -65, 250, 115, -145, 195, 235, 135],
  },
  {
    meta: {
      symbol: "0P0000BONO.F",
      shortName: "Vanguard Euro Government Bond Index EUR Acc",
      exchangeName: "FRA",
      currency: "EUR",
    },
    startPriceCents: 9800,
    pattern: [35, 25, -40, 45, 30, -25, 50, 20, -35, 40, 35, 30],
  },
];

function lastBusinessDayOfMonth(year: number, month: number): string {
  const date = new Date(Date.UTC(year, month, 0));
  const dayOfWeek = date.getUTCDay();
  if (dayOfWeek === 0) {
    date.setUTCDate(date.getUTCDate() - 2);
  } else if (dayOfWeek === 6) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return date.toISOString().slice(0, 10);
}

function generateDeterministicSeries(
  spec: DefaultSeriesSpec,
  fromYear = 2021,
  toYear = 2026,
): MarketDailySeries {
  const quotes: MarketDailyQuote[] = [];
  let priceCents = spec.startPriceCents;
  let stepIndex = 0;

  for (let year = fromYear; year <= toYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const bps = spec.pattern[stepIndex % spec.pattern.length] ?? 100;
      stepIndex += 1;

      const midPriceCents = Math.max(
        100,
        Math.round(priceCents * (1 + bps / 20_000)),
      );
      priceCents = Math.max(100, Math.round(priceCents * (1 + bps / 10_000)));

      const midDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-15`;
      quotes.push(
        {
          date: midDate,
          closePrice: trimTrailingDecimalZeros((midPriceCents / 100).toFixed(2)),
        },
        {
          date: lastBusinessDayOfMonth(year, month),
          closePrice: trimTrailingDecimalZeros((priceCents / 100).toFixed(2)),
        },
      );
    }
  }

  return { meta: spec.meta, quotes };
}

export function buildDefaultSeriesFixtures(): Map<string, MarketDailySeries> {
  const map = new Map<string, MarketDailySeries>();
  for (const spec of DEFAULT_SERIES_SPECS) {
    map.set(spec.meta.symbol, generateDeterministicSeries(spec));
  }
  return map;
}
