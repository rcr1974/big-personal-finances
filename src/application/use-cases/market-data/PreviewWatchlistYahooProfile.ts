import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type { WatchlistInstrumentRepository } from "@/domain/ports/repositories";
import {
  EMPTY_WATCHLIST_PROFILE_SNAPSHOT,
  WatchlistProfileEnricher,
  type WatchlistProfileSnapshot,
} from "@/domain/services/WatchlistProfileEnricher";
import {
  PreviewWatchlistYahooProfileInputSchema,
  PreviewWatchlistYahooProfileResponseSchema,
  type ParsedPreviewWatchlistYahooProfileInput,
  type PreviewWatchlistYahooProfileInput,
  type PreviewWatchlistYahooProfileResponseDto,
} from "@/shared/contracts/profile-enrichment.contract";

export interface PreviewWatchlistYahooProfileDeps {
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findById">;
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchInstrumentSummary"
  >;
}

export class PreviewWatchlistYahooProfileUseCase {
  private readonly deps: PreviewWatchlistYahooProfileDeps;

  constructor(deps: PreviewWatchlistYahooProfileDeps) {
    this.deps = deps;
  }

  private async resolveCurrentSnapshot(
    userId: string,
    parsed: ParsedPreviewWatchlistYahooProfileInput,
  ): Promise<WatchlistProfileSnapshot> {
    if (parsed.instrumentId === undefined) {
      return parsed.currentValues ?? EMPTY_WATCHLIST_PROFILE_SNAPSHOT;
    }

    const existing = await this.deps.watchlistInstruments.findById(
      userId,
      parsed.instrumentId,
    );
    if (existing === null) {
      throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
        instrumentId: parsed.instrumentId,
      });
    }

    if (parsed.currentValues !== undefined) {
      return parsed.currentValues;
    }

    return {
      assetManager: existing.assetManager,
      category: existing.category,
      terBps: existing.terBps,
      aumMillions: existing.aumMillions,
      aumCurrency: existing.aumCurrency,
      dividendYieldBps: existing.dividendYieldBps,
      description: existing.description,
    };
  }

  async execute(
    userId: string,
    input: PreviewWatchlistYahooProfileInput,
  ): Promise<PreviewWatchlistYahooProfileResponseDto> {
    const parsed = PreviewWatchlistYahooProfileInputSchema.parse(input);
    const current = await this.resolveCurrentSnapshot(userId, parsed);

    const summary = await this.deps.marketDataProvider.fetchInstrumentSummary({
      symbol: parsed.yahooTicker,
    });

    const preview = WatchlistProfileEnricher.buildPreview({
      yahooTicker: summary.symbol,
      yahooProfile: summary.profile,
      current,
    });

    return parseOutputDto(PreviewWatchlistYahooProfileResponseSchema, preview);
  }
}
