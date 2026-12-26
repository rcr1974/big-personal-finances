import type { RawMarketSymbolCandidate } from "@/domain/ports/MarketDataProvider";

interface SearchFixtureEntry {
  readonly aliases: readonly string[];
  readonly candidate: RawMarketSymbolCandidate;
}

const DEFAULT_SEARCH_CATALOG: readonly SearchFixtureEntry[] = [
  // ISIN IE00BK5BQT80 — Vanguard FTSE All-World UCITS ETF Acc
  // VWRA.L aparece deliberadamente primero y con score alto para validar que YahooSymbolRanker prioriza EUR (VWCE.DE)
  {
    aliases: ["IE00BK5BQT80", "VANGUARD", "ALL-WORLD", "FTSE ALL-WORLD"],
    candidate: {
      symbol: "VWRA.L",
      name: "Vanguard FTSE All-World UCITS ETF (USD) Accumulating",
      exchange: "LSE",
      exchangeDisplay: "London",
      quoteType: "ETF",
      currency: "USD",
      score: 48_000,
    },
  },
  {
    aliases: ["IE00BK5BQT80", "VANGUARD", "ALL-WORLD", "FTSE ALL-WORLD"],
    candidate: {
      symbol: "VWCE.DE",
      name: "Vanguard FTSE All-World UCITS ETF (USD) Accumulating",
      exchange: "GER",
      exchangeDisplay: "XETRA",
      quoteType: "ETF",
      currency: "EUR",
      score: 36_000,
    },
  },
  {
    aliases: ["IE00BK5BQT80", "VANGUARD", "ALL-WORLD", "FTSE ALL-WORLD"],
    candidate: {
      symbol: "VWCE.MI",
      name: "Vanguard FTSE All-World UCITS ETF (USD) Accumulating",
      exchange: "MIL",
      exchangeDisplay: "Milan",
      quoteType: "ETF",
      currency: "EUR",
      score: 26_000,
    },
  },
  {
    aliases: ["IE00BK5BQT80", "VANGUARD", "ALL-WORLD", "FTSE ALL-WORLD"],
    candidate: {
      symbol: "VWCE.AS",
      name: "Vanguard FTSE All-World UCITS ETF (USD) Accumulating",
      exchange: "AMS",
      exchangeDisplay: "Amsterdam",
      quoteType: "ETF",
      currency: "EUR",
      score: 24_000,
    },
  },
  // ISIN IE00B03HD191 — Vanguard Global Stock Index Fund Investor EUR Acc
  {
    aliases: ["IE00B03HD191", "VANGUARD", "VANGUARD GLOBAL STOCK", "MSCI WORLD"],
    candidate: {
      symbol: "0P00000RQC.F",
      name: "Vanguard Global Stock Index Fund Investor EUR Accumulation",
      exchange: "FRA",
      exchangeDisplay: "Frankfurt",
      quoteType: "MUTUALFUND",
      currency: "EUR",
      score: 32_000,
    },
  },
  // ISIN IE00B4L5Y983 — iShares Core MSCI World UCITS ETF
  {
    aliases: ["IE00B4L5Y983", "MSCI WORLD", "ISHARES"],
    candidate: {
      symbol: "SWDA.L",
      name: "iShares Core MSCI World UCITS ETF USD (Acc)",
      exchange: "LSE",
      exchangeDisplay: "London",
      quoteType: "ETF",
      currency: "GBP",
      score: 42_000,
    },
  },
  {
    aliases: ["IE00B4L5Y983", "MSCI WORLD", "ISHARES"],
    candidate: {
      symbol: "IWDA.AS",
      name: "iShares Core MSCI World UCITS ETF USD (Acc)",
      exchange: "AMS",
      exchangeDisplay: "Amsterdam",
      quoteType: "ETF",
      currency: "EUR",
      score: 35_000,
    },
  },
  {
    aliases: ["IE00B4L5Y983", "MSCI WORLD", "ISHARES"],
    candidate: {
      symbol: "EUNL.DE",
      name: "iShares Core MSCI World UCITS ETF USD (Acc)",
      exchange: "GER",
      exchangeDisplay: "XETRA",
      quoteType: "ETF",
      currency: "EUR",
      score: 30_000,
    },
  },
  // S&P 500 — Índices y ETFs
  {
    aliases: ["S&P 500", "SP500", "SP 500", "VANGUARD"],
    candidate: {
      symbol: "VUAA.DE",
      name: "Vanguard S&P 500 UCITS ETF (USD) Accumulating",
      exchange: "GER",
      exchangeDisplay: "XETRA",
      quoteType: "ETF",
      currency: "EUR",
      score: 29_000,
    },
  },
  {
    aliases: ["S&P 500", "SP500", "SP 500"],
    candidate: {
      symbol: "SPY",
      name: "SPDR S&P 500 ETF Trust",
      exchange: "PCX",
      exchangeDisplay: "NYSEArca",
      quoteType: "ETF",
      currency: "USD",
      score: 55_000,
    },
  },
  {
    aliases: ["S&P 500", "SP500", "SP 500"],
    candidate: {
      symbol: "^GSPC",
      name: "S&P 500",
      exchange: "SNP",
      exchangeDisplay: "SNP",
      quoteType: "INDEX",
      currency: "USD",
      score: 50_000,
    },
  },
];

export function matchDefaultSearchFixtures(
  normalizedQuery: string,
): RawMarketSymbolCandidate[] {
  const needle = normalizedQuery.trim().toUpperCase();
  if (needle.length === 0) {
    return [];
  }

  const matched = new Map<string, RawMarketSymbolCandidate>();

  for (const entry of DEFAULT_SEARCH_CATALOG) {
    const matchesAlias = entry.aliases.some(
      (alias) => alias.includes(needle) || needle.includes(alias),
    );
    const matchesSymbol = entry.candidate.symbol.toUpperCase().includes(needle);
    const matchesName = entry.candidate.name.toUpperCase().includes(needle);

    if (matchesAlias || matchesSymbol || matchesName) {
      matched.set(entry.candidate.symbol, entry.candidate);
    }
  }

  return Array.from(matched.values());
}
