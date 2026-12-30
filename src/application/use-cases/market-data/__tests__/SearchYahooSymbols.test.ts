import { describe, expect, it, vi } from "vitest";
import { SearchYahooSymbolsUseCase } from "@/application/use-cases/market-data/SearchYahooSymbols";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";

function createStubProvider(
  overrides: Partial<MarketDataProvider> = {},
): MarketDataProvider {
  return {
    fetchDailySeries: vi.fn(),
    searchSymbols: vi.fn(),
    fetchInstrumentSummary: vi.fn(),
    fetchDividendAndSplitEvents: vi.fn(),
    fetchFullMarketHistory: vi.fn(),
    ...overrides,
  };
}

describe("SearchYahooSymbolsUseCase (Spec 18 — S44)", () => {
  it("valida la consulta, invoca searchSymbols y ordena candidatos priorizando EUR y bolsas europeas", async () => {
    const searchSymbols = vi.fn<MarketDataProvider["searchSymbols"]>().mockResolvedValue({
      query: "IE00BK5BQT80",
      currencyEnriched: true,
      candidates: [
        {
          symbol: "VWRA.L",
          name: "Vanguard FTSE All-World UCITS ETF USD",
          exchange: "LSE",
          exchangeDisplay: "London",
          quoteType: "ETF",
          currency: "USD",
          score: 30_000,
        },
        {
          symbol: "VWCE.DE",
          name: "Vanguard FTSE All-World UCITS ETF EUR",
          exchange: "GER",
          exchangeDisplay: "XETRA",
          quoteType: "ETF",
          currency: "EUR",
          score: 20_000,
        },
      ],
    });
    const useCase = new SearchYahooSymbolsUseCase({
      marketDataProvider: createStubProvider({ searchSymbols }),
    });

    const result = await useCase.execute("local-user", {
      q: "  IE00BK5BQT80  ",
    });

    expect(searchSymbols).toHaveBeenCalledTimes(1);
    expect(searchSymbols).toHaveBeenCalledWith({ query: "IE00BK5BQT80" });
    expect(result.query).toBe("IE00BK5BQT80");
    expect(result.currencyEnriched).toBe(true);
    expect(result.candidates.map((item) => item.symbol)).toEqual([
      "VWCE.DE",
      "VWRA.L",
    ]);
    expect(result.candidates[0]?.isEur).toBe(true);
    expect(result.candidates[1]?.isEur).toBe(false);
  });

  it("propaga currencyEnriched=false cuando el proveedor degrada el enriquecimiento de divisa", async () => {
    const searchSymbols = vi.fn<MarketDataProvider["searchSymbols"]>().mockResolvedValue({
      query: "IWDA",
      currencyEnriched: false,
      candidates: [
        {
          symbol: "SWDA.L",
          name: "iShares Core MSCI World",
          exchange: "LSE",
          exchangeDisplay: "London",
          quoteType: "ETF",
          currency: null,
          score: 50_000,
        },
        {
          symbol: "IWDA.AS",
          name: "iShares Core MSCI World",
          exchange: "AMS",
          exchangeDisplay: "Amsterdam",
          quoteType: "ETF",
          currency: null,
          score: 10_000,
        },
      ],
    });
    const useCase = new SearchYahooSymbolsUseCase({
      marketDataProvider: createStubProvider({ searchSymbols }),
    });

    const result = await useCase.execute("local-user", { q: "IWDA" });

    expect(result.currencyEnriched).toBe(false);
    expect(result.candidates.map((item) => item.symbol)).toEqual([
      "IWDA.AS",
      "SWDA.L",
    ]);
  });

  it("lanza ValidationError sin invocar al proveedor cuando la consulta es inválida o contiene URL", async () => {
    const searchSymbols = vi.fn<MarketDataProvider["searchSymbols"]>();
    const useCase = new SearchYahooSymbolsUseCase({
      marketDataProvider: createStubProvider({ searchSymbols }),
    });

    await expect(
      useCase.execute("local-user", { q: "A" }),
    ).rejects.toThrow(ValidationError);
    await expect(
      useCase.execute("local-user", { q: "https://evil.com/search" }),
    ).rejects.toThrow(ValidationError);

    expect(searchSymbols).not.toHaveBeenCalled();
  });

  it("propaga ExternalMarketDataError del proveedor sin alterarlo", async () => {
    const providerError = new ExternalMarketDataError(
      "MARKET_DATA_RATE_LIMITED",
      "Límite alcanzado",
      429,
    );
    const searchSymbols = vi
      .fn<MarketDataProvider["searchSymbols"]>()
      .mockRejectedValue(providerError);
    const useCase = new SearchYahooSymbolsUseCase({
      marketDataProvider: createStubProvider({ searchSymbols }),
    });

    await expect(
      useCase.execute("local-user", { q: "Vanguard" }),
    ).rejects.toBe(providerError);
  });
});
