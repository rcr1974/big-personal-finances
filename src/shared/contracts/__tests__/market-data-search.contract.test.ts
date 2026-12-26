import { describe, expect, it } from "vitest";
import { YahooSearchQuoteTypeSchema } from "@/shared/contracts/enums.contract";
import {
  SearchYahooSymbolsResponseSchema,
  YAHOO_SEARCH_FORBIDDEN_REGEX,
  YahooSearchQuerySchema,
  YahooSymbolCandidateSchema,
} from "@/shared/contracts/market-data.contract";

describe("Contratos Zod del buscador Yahoo (Spec 18 — S44)", () => {
  it("valida YahooSearchQuoteTypeSchema con los tipos permitidos", () => {
    expect(YahooSearchQuoteTypeSchema.options).toEqual([
      "EQUITY",
      "ETF",
      "MUTUALFUND",
      "INDEX",
    ]);
  });

  describe("YahooSearchQuerySchema (anti-URL e inyección)", () => {
    it("acepta ISINs, tickers y nombres con espacios o acentos normalizando trim", () => {
      expect(YahooSearchQuerySchema.parse({ q: "  IE00BK5BQT80  " })).toEqual({
        q: "IE00BK5BQT80",
      });
      expect(
        YahooSearchQuerySchema.parse({ q: "Vanguard Global Stock Index" }),
      ).toEqual({
        q: "Vanguard Global Stock Index",
      });
      expect(YahooSearchQuerySchema.parse({ q: "S&P 500 Índice EUR" })).toEqual(
        {
          q: "S&P 500 Índice EUR",
        },
      );
      expect(YahooSearchQuerySchema.parse({ q: "AB" })).toEqual({ q: "AB" });
      expect(YahooSearchQuerySchema.parse({ q: "A".repeat(80) })).toEqual({
        q: "A".repeat(80),
      });
    });

    it("rechaza consultas cortas, largas, URLs, caracteres peligrosos y caracteres de control", () => {
      const invalidQueries = [
        "",
        " ",
        "A",
        " A ",
        "A".repeat(81),
        "http://evil.com/search",
        "https://query1.finance.yahoo.com/v1/search",
        "HTTPS://evil.test",
        "VWCE<script>",
        "VWCE>out",
        "VWCE{a}",
        "VWCE\\DE",
        "VWCE?q=1",
        "VWCE#frag",
        "user@VWCE",
        "VWCE\u0000DE",
        "VWCE\nX-Injected: 1",
        "VWCE\r\nDE",
        "VWCE\u001fDE",
        "VWCE\u007fDE",
      ];

      expect(YAHOO_SEARCH_FORBIDDEN_REGEX.test("https://evil.com")).toBe(true);

      for (const candidate of invalidQueries) {
        expect(
          YahooSearchQuerySchema.safeParse({ q: candidate }).success,
          `Consulta inválida aceptada: ${JSON.stringify(candidate)}`,
        ).toBe(false);
      }
    });
  });

  describe("YahooSymbolCandidateSchema y SearchYahooSymbolsResponseSchema", () => {
    const validCandidate = {
      symbol: "vwce.de",
      name: "Vanguard FTSE All-World UCITS ETF",
      exchange: "GER",
      exchangeDisplay: "XETRA",
      quoteType: "ETF" as const,
      currency: "EUR",
      isEur: true,
      isEuropeanExchange: true,
    };

    it("valida candidatos válidos y normaliza symbol a mayúsculas", () => {
      const parsed = YahooSymbolCandidateSchema.parse(validCandidate);
      expect(parsed.symbol).toBe("VWCE.DE");
      expect(parsed.isEur).toBe(true);
    });

    it("rechaza más de 10 candidatos en SearchYahooSymbolsResponseSchema", () => {
      const ok = SearchYahooSymbolsResponseSchema.parse({
        query: "IE00BK5BQT80",
        currencyEnriched: true,
        candidates: Array.from({ length: 10 }, (_, idx) => ({
          ...validCandidate,
          symbol: `ETF${idx}.DE`,
        })),
      });
      expect(ok.candidates).toHaveLength(10);

      expect(
        SearchYahooSymbolsResponseSchema.safeParse({
          query: "IE00BK5BQT80",
          currencyEnriched: true,
          candidates: Array.from({ length: 11 }, (_, idx) => ({
            ...validCandidate,
            symbol: `ETF${idx}.DE`,
          })),
        }).success,
      ).toBe(false);
    });

    it("rechaza metadatos de candidato sobredimensionados", () => {
      expect(
        YahooSymbolCandidateSchema.safeParse({
          ...validCandidate,
          name: "N".repeat(161),
        }).success,
      ).toBe(false);
      expect(
        YahooSymbolCandidateSchema.safeParse({
          ...validCandidate,
          exchange: "E".repeat(41),
        }).success,
      ).toBe(false);
      expect(
        YahooSymbolCandidateSchema.safeParse({
          ...validCandidate,
          exchangeDisplay: "D".repeat(81),
        }).success,
      ).toBe(false);
      expect(
        YahooSymbolCandidateSchema.safeParse({
          ...validCandidate,
          currency: "CURRENCY_TOO_LONG",
        }).success,
      ).toBe(false);
    });
  });
});
