import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentXRaySnapshotRepository,
  ValuationRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import {
  XRayOverlapCalculator,
  type XRayOverlapCandidateInstrument,
} from "@/domain/services/enrichment/XRayOverlapCalculator";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import {
  XRayOverlapQuerySchema,
  XRayOverlapResponseSchema,
  type XRayOverlapQuery,
  type XRayOverlapResponseDto,
} from "@/shared/contracts/xray.contract";

export interface GetXRayOverlapDeps {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findByScope"
  >;
  readonly vehicles?: Pick<VehicleRepository, "findAll"> | undefined;
  readonly valuations?: Pick<ValuationRepository, "findAll"> | undefined;
  readonly clock: Clock;
}

function resolveEffectiveMode(
  scope: MarketDataScope,
  requestedMode: XRayOverlapMode | undefined,
): XRayOverlapMode {
  if (scope === "watchlist") {
    if (requestedMode === "portfolio_weighted") {
      throw new ValidationError(
        "El modo ponderado por cartera solo está disponible en Análisis.",
        { scope, mode: requestedMode },
      );
    }
    return "equal";
  }
  return requestedMode ?? "portfolio_weighted";
}

export class GetXRayOverlapUseCase {
  private readonly deps: GetXRayOverlapDeps;

  constructor(deps: GetXRayOverlapDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    scope: MarketDataScope,
    query?: XRayOverlapQuery,
  ): Promise<XRayOverlapResponseDto> {
    const parsedQuery = XRayOverlapQuerySchema.parse(query ?? {});
    const mode = resolveEffectiveMode(scope, parsedQuery.mode);

    const [rawInstruments, scopeSnapshots, vehicleSnapshots] = await Promise.all([
      scope === "analysis"
        ? this.deps.analysisInstruments.findAll(userId)
        : this.deps.watchlistInstruments.findAll(userId),
      this.deps.instrumentXraySnapshots.findByScope(userId, scope),
      scope === "analysis"
        ? this.deps.instrumentXraySnapshots.findByScope(userId, "vehicle")
        : Promise.resolve([]),
    ]);

    const instruments: XRayOverlapCandidateInstrument[] = rawInstruments.map(
      (inst) => ({
        id: inst.id,
        name: inst.name,
        yahooTicker: inst.yahooTicker,
        isBenchmark: inst.isBenchmark,
        linkedVehicleId: inst.linkedVehicleId,
      }),
    );

    const scopeSnapshotsByTargetId = new Map(
      scopeSnapshots.flatMap((snap) => {
        const targetId =
          snap.scope === "analysis"
            ? snap.analysisInstrumentId
            : snap.watchlistInstrumentId;
        return targetId !== null ? [[targetId, snap] as const] : [];
      }),
    );
    const vehicleSnapshotsById = new Map(
      vehicleSnapshots.flatMap((snap) =>
        snap.vehicleId !== null ? [[snap.vehicleId, snap] as const] : [],
      ),
    );

    const snapshotsByInstrumentId = new Map<
      string,
      (typeof scopeSnapshots)[number]
    >();
    for (const inst of instruments) {
      const resolved =
        scope === "analysis" && inst.linkedVehicleId !== null
          ? (vehicleSnapshotsById.get(inst.linkedVehicleId) ??
            scopeSnapshotsByTargetId.get(inst.id))
          : scopeSnapshotsByTargetId.get(inst.id);
      if (resolved !== undefined) {
        snapshotsByInstrumentId.set(inst.id, resolved);
      }
    }

    let portfolioValuesByVehicleId: Map<string, number> | undefined;
    if (
      mode === "portfolio_weighted" &&
      this.deps.vehicles !== undefined &&
      this.deps.valuations !== undefined
    ) {
      const [activeVehicles, allValuations] = await Promise.all([
        this.deps.vehicles.findAll(userId, { includeArchived: false }),
        this.deps.valuations.findAll(userId),
      ]);

      const valuationsByVehicle = new Map<string, typeof allValuations>();
      for (const val of allValuations) {
        const list = valuationsByVehicle.get(val.vehicleId) ?? [];
        list.push(val);
        valuationsByVehicle.set(val.vehicleId, list);
      }

      const asOfMonth = this.deps.clock.currentYearMonth();
      portfolioValuesByVehicleId = new Map<string, number>();
      for (const vehicle of activeVehicles) {
        const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
          vehicle,
          valuationsByVehicle.get(vehicle.id) ?? [],
          asOfMonth,
        );
        portfolioValuesByVehicleId.set(vehicle.id, resolved.valueCents);
      }
    }

    const result = XRayOverlapCalculator.calculate({
      scope,
      mode,
      instruments,
      snapshotsByInstrumentId,
      portfolioValuesByVehicleId,
      selectedInstrumentIds: parsedQuery.instrumentIds,
    });

    return parseOutputDto(XRayOverlapResponseSchema, result);
  }
}
