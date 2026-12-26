import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { buildGetInstrumentXRayResponse } from "./enrichment-dto.mapper";

export interface GetInstrumentXRayDeps {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentId"
  >;
}

export class GetInstrumentXRayUseCase {
  private readonly deps: GetInstrumentXRayDeps;

  constructor(deps: GetInstrumentXRayDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<GetInstrumentXRayResponseDto> {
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
      await this.deps.instrumentXraySnapshots.findByScopeAndInstrumentId(
        userId,
        scope,
        instrumentId,
      );

    return buildGetInstrumentXRayResponse({
      scope,
      instrumentId: instrument.id,
      instrumentName: instrument.name,
      yahooTicker: instrument.yahooTicker,
      snapshot,
    });
  }
}
