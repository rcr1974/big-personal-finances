import { ValidationError } from "@/domain/errors/DomainError";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import { YahooSymbolRanker } from "@/domain/services/YahooSymbolRanker";
import {
  YahooSearchQuerySchema,
  type SearchYahooSymbolsResponseDto,
  type YahooSearchQueryInput,
} from "@/shared/contracts/market-data-search.contract";

export interface SearchYahooSymbolsDeps {
  readonly marketDataProvider: MarketDataProvider;
}

export class SearchYahooSymbolsUseCase {
  constructor(private readonly deps: SearchYahooSymbolsDeps) {}

  async execute(
    _userId: string,
    input: YahooSearchQueryInput,
  ): Promise<SearchYahooSymbolsResponseDto> {
    const parsed = YahooSearchQuerySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ??
          "La consulta de búsqueda en Yahoo Finance no es válida.",
        { field: "q" },
      );
    }

    const searchResult = await this.deps.marketDataProvider.searchSymbols({
      query: parsed.data.q,
    });

    const candidates = YahooSymbolRanker.rankCandidates(
      searchResult.candidates,
    );

    return {
      query: searchResult.query,
      currencyEnriched: searchResult.currencyEnriched,
      candidates,
    };
  }
}
