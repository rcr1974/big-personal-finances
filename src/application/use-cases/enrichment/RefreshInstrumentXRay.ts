import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  RefreshInstrumentXRayInputSchema,
  type GetInstrumentXRayResponseDto,
  type RefreshInstrumentXRayInput,
} from "@/shared/contracts/xray.contract";
import { buildGetInstrumentXRayResponse } from "./enrichment-dto.mapper";
import {
  buildMergedXRaySnapshotFromSummary,
  loadAndMaybeSaveTargetTicker,
} from "./enrichment-target.helpers";
import { resolveCanonicalXRayTarget } from "./xray-canonical-target.helpers";

export interface RefreshInstrumentXRayRepositories {
  readonly vehicles?:
    | (Pick<VehicleRepository, "findById" | "update"> &
        Partial<Pick<VehicleRepository, "findByIdentifiers">>)
    | undefined;
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "update"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById" | "update"
  >;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScopeAndInstrumentId" | "upsert"
  >;
}

export interface RefreshInstrumentXRayDeps {
  readonly unitOfWork: UnitOfWork<RefreshInstrumentXRayRepositories>;
  readonly vehicles?: Pick<VehicleRepository, "findById"> | undefined;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "findById"
  >;
  readonly marketDataProvider: Pick<
    MarketDataProvider,
    "fetchInstrumentSummary"
  >;
  readonly clock: Clock;
}

export class RefreshInstrumentXRayUseCase {
  private readonly deps: RefreshInstrumentXRayDeps;

  constructor(deps: RefreshInstrumentXRayDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: RefreshInstrumentXRayInput,
  ): Promise<GetInstrumentXRayResponseDto> {
    const parsed = RefreshInstrumentXRayInputSchema.parse(input);
    const { scope, instrumentId, yahooTicker, saveYahooTicker, resetManual } =
      parsed;

    await resolveCanonicalXRayTarget({
      scope,
      userId,
      targetId: instrumentId,
      deps: {
        vehicles: this.deps.vehicles,
        analysisInstruments: this.deps.analysisInstruments,
        watchlistInstruments: this.deps.watchlistInstruments,
      },
    });

    const summary = await this.deps.marketDataProvider.fetchInstrumentSummary({
      symbol: yahooTicker,
    });
    const nowIso = this.deps.clock.nowIso();

    return this.deps.unitOfWork.run(async (repos) => {
      const target = await resolveCanonicalXRayTarget({
        scope,
        userId,
        targetId: instrumentId,
        deps: {
          vehicles: repos.vehicles,
          analysisInstruments: repos.analysisInstruments,
          watchlistInstruments: repos.watchlistInstruments,
        },
      });

      const existingSnapshot =
        await repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
          userId,
          target.canonicalScope,
          target.canonicalTargetId,
        );

      const { instrumentName, effectiveTicker } =
        await loadAndMaybeSaveTargetTicker({
          repos,
          scope,
          userId,
          instrumentId,
          yahooTicker,
          saveYahooTicker,
          nowIso,
        });

      const snapshot = buildMergedXRaySnapshotFromSummary({
        existing: existingSnapshot,
        userId,
        target,
        yahooTicker,
        summary,
        resetManual,
        nowIso,
      });

      await repos.instrumentXraySnapshots.upsert(userId, snapshot);

      return buildGetInstrumentXRayResponse({
        scope,
        instrumentId,
        instrumentName,
        yahooTicker: effectiveTicker,
        snapshot,
      });
    });
  }
}
