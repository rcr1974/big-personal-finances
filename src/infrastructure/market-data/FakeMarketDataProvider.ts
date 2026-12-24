import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailyQuote,
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
  MarketSymbolMeta,
} from "@/domain/ports/MarketDataProvider";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";

export interface FakeMarketDataProviderOptions {
  readonly seriesBySymbol?:
    | Readonly<Record<string, MarketDailySeries>>
    | undefined;
  readonly errorsBySymbol?:
    | Readonly<Record<string, ExternalMarketDataError>>
    | undefined;
}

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
  meta: MarketSymbolMeta,
  startPriceCents: number,
  monthlyReturnsBpsPattern: readonly number[],
  fromYear = 2021,
  toYear = 2026,
): MarketDailySeries {
  const quotes: MarketDailyQuote[] = [];
  let priceCents = startPriceCents;
  let stepIndex = 0;

  for (let year = fromYear; year <= toYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const bps =
        monthlyReturnsBpsPattern[stepIndex % monthlyReturnsBpsPattern.length] ??
        100;
      stepIndex += 1;

      const midPriceCents = Math.max(
        100,
        Math.round(priceCents * (1 + bps / 20_000)),
      );
      priceCents = Math.max(100, Math.round(priceCents * (1 + bps / 10_000)));

      const midDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-15`;
      const lastBizDate = lastBusinessDayOfMonth(year, month);

      quotes.push({
        date: midDate,
        closePrice: (midPriceCents / 100).toFixed(2).replace(/\.?0+$/, ""),
      });
      quotes.push({
        date: lastBizDate,
        closePrice: (priceCents / 100).toFixed(2).replace(/\.?0+$/, ""),
      });
    }
  }

  return { meta, quotes };
}

function buildDefaultFixtures(): Map<string, MarketDailySeries> {
  const map = new Map<string, MarketDailySeries>();

  map.set(
    "VWCE.DE",
    generateDeterministicSeries(
      {
        symbol: "VWCE.DE",
        shortName: "Vanguard FTSE All-World UCITS ETF",
        exchangeName: "GER",
        currency: "EUR",
      },
      9500,
      [180, 120, -90, 210, 150, -60, 240, 110, -140, 190, 220, 130],
    ),
  );

  map.set(
    "0P00000RQC.F",
    generateDeterministicSeries(
      {
        symbol: "0P00000RQC.F",
        shortName: "Vanguard Global Stock Index Inv EUR Acc",
        exchangeName: "FRA",
        currency: "EUR",
      },
      3200,
      [200, 110, -80, 190, 140, -50, 230, 95, -130, 175, 210, 125],
    ),
  );

  map.set(
    "IWDA.AS",
    generateDeterministicSeries(
      {
        symbol: "IWDA.AS",
        shortName: "iShares Core MSCI World UCITS ETF",
        exchangeName: "AMS",
        currency: "EUR",
      },
      7100,
      [195, 115, -85, 205, 145, -55, 235, 105, -135, 185, 215, 120],
    ),
  );

  map.set(
    "^GSPC",
    generateDeterministicSeries(
      {
        symbol: "^GSPC",
        shortName: "S&P 500",
        exchangeName: "SNP",
        currency: "USD",
      },
      420_000,
      [210, 130, -110, 240, 160, -70, 260, 120, -160, 200, 250, 140],
    ),
  );

  map.set(
    "SPY",
    generateDeterministicSeries(
      {
        symbol: "SPY",
        shortName: "SPDR S&P 500 ETF Trust",
        exchangeName: "PCX",
        currency: "USD",
      },
      42_000,
      [210, 130, -110, 240, 160, -70, 260, 120, -160, 200, 250, 140],
    ),
  );

  return map;
}

export class FakeMarketDataProvider implements MarketDataProvider {
  private readonly seriesMap: Map<string, MarketDailySeries>;
  private readonly errorsMap: Map<string, ExternalMarketDataError>;
  readonly calls: MarketDailySeriesQuery[] = [];

  constructor(options: FakeMarketDataProviderOptions = {}) {
    this.seriesMap = buildDefaultFixtures();
    this.errorsMap = new Map();

    if (options.seriesBySymbol !== undefined) {
      for (const [symbol, series] of Object.entries(options.seriesBySymbol)) {
        this.seriesMap.set(symbol.trim().toUpperCase(), series);
      }
    }

    if (options.errorsBySymbol !== undefined) {
      for (const [symbol, error] of Object.entries(options.errorsBySymbol)) {
        this.errorsMap.set(symbol.trim().toUpperCase(), error);
      }
    }
  }

  async fetchDailySeries(
    query: MarketDailySeriesQuery,
  ): Promise<MarketDailySeries> {
    const parsedSymbol = YahooTickerSchema.safeParse(query.symbol);
    if (!parsedSymbol.success) {
      throw new ValidationError(
        parsedSymbol.error.issues[0]?.message ??
          "Formato de ticker Yahoo no válido.",
        { field: "symbol" },
      );
    }

    if (
      !IsoDateSchema.safeParse(query.fromDate).success ||
      !IsoDateSchema.safeParse(query.toDate).success ||
      query.fromDate > query.toDate
    ) {
      throw new ValidationError(
        "El rango de fechas solicitado para Yahoo Finance no es válido.",
        { fromDate: query.fromDate, toDate: query.toDate },
      );
    }

    const symbol = parsedSymbol.data;
    this.calls.push({
      symbol,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });

    const configuredError = this.errorsMap.get(symbol);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const series = this.seriesMap.get(symbol);
    if (series === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_NOT_FOUND",
        "No se ha encontrado el ticker indicado en Yahoo Finance.",
        404,
        { symbol },
      );
    }

    return {
      meta: series.meta,
      quotes: series.quotes.filter(
        (quote) =>
          quote.date >= query.fromDate && quote.date <= query.toDate,
      ),
    };
  }
}
