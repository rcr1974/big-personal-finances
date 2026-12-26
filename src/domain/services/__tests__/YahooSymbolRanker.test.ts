import { describe, expect, it } from "vitest";
import type { RawMarketSymbolCandidate } from "@/domain/ports/MarketDataProvider";
import {
  YahooSymbolRanker,
  isEuropeanExchangeSymbol,
} from "@/domain/services/YahooSymbolRanker";

function makeCandidate(
  overrides: Partial<RawMarketSymbolCandidate> & {
    readonly symbol: string;
  },
): RawMarketSymbolCandidate {
  return {
    name: "Instrumento de Prueba",
    exchange: "GER",
    exchangeDisplay: "XETRA",
    quoteType: "ETF",
    currency: null,
    score: 1000,
    ...overrides,
  };
}

describe("YahooSymbolRanker (Spec 18 — S44)", () => {
  it("prioriza siempre EUR (+100) por encima de USD/GBP aunque Yahoo asigne mayor score a la cotización en USD", () => {
    const raw: RawMarketSymbolCandidate[] = [
      makeCandidate({
        symbol: "VWRA.L",
        name: "Vanguard FTSE All-World UCITS ETF USD",
        exchange: "LSE",
        exchangeDisplay: "London",
        quoteType: "ETF",
        currency: "USD",
        score: 50_000,
      }),
      makeCandidate({
        symbol: "VWCE.DE",
        name: "Vanguard FTSE All-World UCITS ETF EUR",
        exchange: "GER",
        exchangeDisplay: "XETRA",
        quoteType: "ETF",
        currency: "eur",
        score: 20_000,
      }),
      makeCandidate({
        symbol: "VWRP.L",
        name: "Vanguard FTSE All-World UCITS ETF GBP",
        exchange: "LSE",
        exchangeDisplay: "London",
        quoteType: "ETF",
        currency: "GBP",
        score: 40_000,
      }),
    ];

    const ranked = YahooSymbolRanker.rankCandidates(raw);

    expect(ranked.map((item) => item.symbol)).toEqual([
      "VWCE.DE",
      "VWRA.L",
      "VWRP.L",
    ]);
    expect(ranked[0]?.currency).toBe("EUR");
    expect(ranked[0]?.isEur).toBe(true);
    expect(ranked[0]?.isEuropeanExchange).toBe(true);
    expect(ranked[1]?.isEur).toBe(false);
    expect(ranked[1]?.isEuropeanExchange).toBe(true);
  });

  it("prioriza bolsas europeas preferentes (.DE, .AS, .MC, .PA, .MI, .F) sobre otras europeas (.L, .SW) y EEUU cuando currency es null", () => {
    const raw: RawMarketSymbolCandidate[] = [
      makeCandidate({
        symbol: "SPY",
        exchange: "PCX",
        currency: null,
        score: 90_000,
      }),
      makeCandidate({
        symbol: "SWDA.L",
        exchange: "LSE",
        currency: null,
        score: 80_000,
      }),
      makeCandidate({
        symbol: "EUNL.DE",
        exchange: "GER",
        currency: null,
        score: 10_000,
      }),
      makeCandidate({
        symbol: "IWDA.AS",
        exchange: "AMS",
        currency: null,
        score: 15_000,
      }),
      makeCandidate({
        symbol: "VWCE.MI",
        exchange: "MIL",
        currency: null,
        score: 10_000,
      }),
    ];

    const ranked = YahooSymbolRanker.rankCandidates(raw);

    expect(ranked.map((item) => item.symbol)).toEqual([
      "IWDA.AS",
      "EUNL.DE",
      "VWCE.MI",
      "SWDA.L",
      "SPY",
    ]);
    expect(isEuropeanExchangeSymbol("EUNL.DE")).toBe(true);
    expect(isEuropeanExchangeSymbol("0P00000RQC.F")).toBe(true);
    expect(isEuropeanExchangeSymbol("SWDA.L")).toBe(true);
    expect(isEuropeanExchangeSymbol("SPY")).toBe(false);
  });

  it("prioriza ETF y MUTUALFUND sobre EQUITY e INDEX en igualdad de divisa y bolsa", () => {
    const raw: RawMarketSymbolCandidate[] = [
      makeCandidate({
        symbol: "IDX.DE",
        quoteType: "INDEX",
        currency: "EUR",
        score: 5000,
      }),
      makeCandidate({
        symbol: "EQ.DE",
        quoteType: "EQUITY",
        currency: "EUR",
        score: 9000,
      }),
      makeCandidate({
        symbol: "FUND.DE",
        quoteType: "MUTUALFUND",
        currency: "EUR",
        score: 1000,
      }),
      makeCandidate({
        symbol: "ETF.DE",
        quoteType: "ETF",
        currency: "EUR",
        score: 2000,
      }),
    ];

    const ranked = YahooSymbolRanker.rankCandidates(raw);

    expect(ranked.map((item) => item.symbol)).toEqual([
      "ETF.DE",
      "FUND.DE",
      "EQ.DE",
      "IDX.DE",
    ]);
  });

  it("desempata de forma determinista por score de Yahoo DESC y símbolo alfabético ASC", () => {
    const raw: RawMarketSymbolCandidate[] = [
      makeCandidate({ symbol: "ZZZ.DE", currency: "EUR", score: 1000 }),
      makeCandidate({ symbol: "AAA.DE", currency: "EUR", score: 1000 }),
      makeCandidate({ symbol: "MMM.DE", currency: "EUR", score: 2500 }),
    ];

    const ranked = YahooSymbolRanker.rankCandidates(raw);
    expect(ranked.map((item) => item.symbol)).toEqual([
      "MMM.DE",
      "AAA.DE",
      "ZZZ.DE",
    ]);
  });

  it("descarta símbolos inválidos o vacíos, deduplica por símbolo normalizado y limita a máximo 10 candidatos", () => {
    const manyCandidates: RawMarketSymbolCandidate[] = [
      makeCandidate({ symbol: "https://evil.com/x", score: 99_999 }),
      makeCandidate({ symbol: "EMPTY.DE", name: "   ", score: 99_999 }),
      makeCandidate({
        symbol: "vwce.de",
        currency: null,
        score: 1000,
      }),
      makeCandidate({
        symbol: "VWCE.DE",
        currency: "EUR",
        score: 1000,
      }),
      ...Array.from({ length: 12 }, (_, idx) =>
        makeCandidate({
          symbol: `ETF${String(idx).padStart(2, "0")}.DE`,
          currency: "EUR",
          score: 500 - idx,
        }),
      ),
    ];

    const ranked = YahooSymbolRanker.rankCandidates(manyCandidates);

    expect(ranked).toHaveLength(10);
    expect(ranked[0]?.symbol).toBe("VWCE.DE");
    expect(ranked[0]?.currency).toBe("EUR");
    expect(new Set(ranked.map((item) => item.symbol)).size).toBe(10);
  });

  it("no muta el array de entrada", () => {
    const raw: readonly RawMarketSymbolCandidate[] = Object.freeze([
      makeCandidate({ symbol: "SPY", currency: "USD", score: 500 }),
      makeCandidate({ symbol: "VWCE.DE", currency: "EUR", score: 100 }),
    ]);

    const ranked = YahooSymbolRanker.rankCandidates(raw);

    expect(ranked[0]?.symbol).toBe("VWCE.DE");
    expect(raw[0]?.symbol).toBe("SPY");
  });
});
