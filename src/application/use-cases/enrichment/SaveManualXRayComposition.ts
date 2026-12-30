import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type { XRaySnapshotScope } from "@/shared/contracts/enums.contract";
import {
  SaveManualXRayCompositionInputSchema,
  type GetInstrumentXRayResponseDto,
  type SaveManualXRayCompositionInput,
} from "@/shared/contracts/xray.contract";
import { buildGetInstrumentXRayResponse } from "./enrichment-dto.mapper";
import {
  buildManualXRaySnapshot,
  resolveCanonicalXRayTarget,
} from "./xray-canonical-target.helpers";

export interface SaveManualXRayCompositionRepositories {
  readonly vehicles?: Pick<VehicleRepository, "findById"> | undefined;
  readonly analysisInstruments?:
    | Pick<AnalysisInstrumentRepository, "findById">
    | undefined;
  readonly watchlistInstruments?:
    | Pick<WatchlistInstrumentRepository, "findById">
    | undefined;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
}

export interface SaveManualXRayCompositionDeps {
  readonly unitOfWork: UnitOfWork<SaveManualXRayCompositionRepositories>;
  readonly clock: Clock;
}

export class SaveManualXRayCompositionUseCase {
  private readonly deps: SaveManualXRayCompositionDeps;

  constructor(deps: SaveManualXRayCompositionDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    scope: XRaySnapshotScope,
    targetId: string,
    input: SaveManualXRayCompositionInput,
  ): Promise<GetInstrumentXRayResponseDto> {
    const parsed = SaveManualXRayCompositionInputSchema.parse(input);
    const nowIso = this.deps.clock.nowIso();

    return this.deps.unitOfWork.run(async (repos) => {
      const target = await resolveCanonicalXRayTarget({
        scope,
        userId,
        targetId,
        deps: {
          vehicles: repos.vehicles,
          analysisInstruments: repos.analysisInstruments,
          watchlistInstruments: repos.watchlistInstruments,
        },
      });

      const existing =
        await repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
          userId,
          target.canonicalScope,
          target.canonicalTargetId,
        );

      const snapshot = buildManualXRaySnapshot({
        userId,
        target,
        existing,
        input: parsed,
        nowIso,
      });

      await repos.instrumentXraySnapshots.upsert(userId, snapshot);

      return buildGetInstrumentXRayResponse({
        scope,
        instrumentId: targetId,
        instrumentName: target.displayName,
        yahooTicker: target.yahooTicker,
        snapshot,
      });
    });
  }
}
