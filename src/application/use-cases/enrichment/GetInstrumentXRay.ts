import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { XRaySnapshotScope } from "@/shared/contracts/enums.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";
import { buildGetInstrumentXRayResponse } from "./enrichment-dto.mapper";
import { resolveCanonicalXRayTarget } from "./xray-canonical-target.helpers";

export interface GetInstrumentXRayDeps {
  readonly vehicles?: Pick<VehicleRepository, "findById"> | undefined;
  readonly analysisInstruments?:
    | Pick<AnalysisInstrumentRepository, "findById">
    | undefined;
  readonly watchlistInstruments?:
    | Pick<WatchlistInstrumentRepository, "findById">
    | undefined;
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
    scope: XRaySnapshotScope,
    instrumentId: string,
  ): Promise<GetInstrumentXRayResponseDto> {
    const target = await resolveCanonicalXRayTarget({
      scope,
      userId,
      targetId: instrumentId,
      deps: {
        vehicles: this.deps.vehicles,
        analysisInstruments: this.deps.analysisInstruments,
        watchlistInstruments: this.deps.watchlistInstruments,
      },
    });

    const snapshot =
      await this.deps.instrumentXraySnapshots.findByScopeAndInstrumentId(
        userId,
        target.canonicalScope,
        target.canonicalTargetId,
      );

    return buildGetInstrumentXRayResponse({
      scope,
      instrumentId,
      instrumentName: target.displayName,
      yahooTicker: target.yahooTicker,
      snapshot,
    });
  }
}
