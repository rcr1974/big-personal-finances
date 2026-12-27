import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentDividendSnapshotRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { GetInstrumentDividendsResponseDto } from "@/shared/contracts/dividends.contract";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import { buildGetInstrumentDividendsResponse } from "./enrichment-dto.mapper";

export interface GetInstrumentDividendsDeps {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly instrumentDividendSnapshots: Pick<
    InstrumentDividendSnapshotRepository,
    "findByScopeAndInstrumentId"
  >;
  readonly clock: Clock;
}

export class GetInstrumentDividendsUseCase {
  private readonly deps: GetInstrumentDividendsDeps;

  constructor(deps: GetInstrumentDividendsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<GetInstrumentDividendsResponseDto> {
    const instrument =
      scope === "analysis"
        ? await this.deps.analysisInstruments.findById(userId, instrumentId)
        : await this.deps.watchlistInstruments.findById(userId, instrumentId);

    if (instrument === null) {
      throw new NotFoundError(
        scope === "analysis"
          ? "Instrumento de análisis no encontrado."
          : "Instrumento de Watchlist no encontrado.",
        { scope, instrumentId },
      );
    }

    const snapshot =
      await this.deps.instrumentDividendSnapshots.findByScopeAndInstrumentId(
        userId,
        scope,
        instrumentId,
      );

    return buildGetInstrumentDividendsResponse({
      scope,
      instrumentId: instrument.id,
      instrumentName: instrument.name,
      yahooTicker: instrument.yahooTicker,
      snapshot,
      currentYear: this.deps.clock.currentYearMonth().year,
    });
  }
}
