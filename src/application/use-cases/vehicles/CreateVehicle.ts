import { buildManualXRaySnapshot } from "@/application/use-cases/enrichment/xray-canonical-target.helpers";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";
import { assertNoDuplicateVehicleIdentifiers } from "@/application/use-cases/vehicles/vehicle-duplicate.helpers";
import { createVehicle } from "@/domain/entities/Vehicle";
import type { Clock } from "@/domain/ports/Clock";
import type {
  InstrumentXRaySnapshotRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  CreateVehicleInputSchema,
  type CreateVehicleInput,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";

export interface CreateVehicleRepositories {
  readonly vehicles: Pick<VehicleRepository, "findByIdentifiers" | "save">;
  readonly instrumentXraySnapshots?:
    | Pick<InstrumentXRaySnapshotRepository, "upsert">
    | undefined;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

export class CreateVehicleUseCase {
  private readonly unitOfWork: UnitOfWork<CreateVehicleRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CreateVehicleRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateVehicleInput,
  ): Promise<VehicleDto> {
    const parsed = CreateVehicleInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      await assertCatalogKeyAllowed({
        repo: repos.catalogOptions,
        userId,
        catalogType: "vehicle_type",
        key: parsed.type,
        nowIso,
      });

      const vehicle = createVehicle({
        id: crypto.randomUUID(),
        userId,
        name: parsed.name,
        isinOrTicker: parsed.isinOrTicker,
        yahooTicker: parsed.yahooTicker ?? null,
        type: parsed.type,
        institution: parsed.institution,
        initialValueCents: parsed.initialValueCents,
        startMonth: parsed.startMonth,
        infoUnits: parsed.infoUnits,
        infoUnitPriceCents: parsed.infoUnitPriceCents,
        bucketKey: parsed.bucketKey ?? null,
        kidRiskLevel: parsed.kidRiskLevel ?? null,
        nowIso,
      });

      await assertNoDuplicateVehicleIdentifiers({
        repo: repos.vehicles,
        userId,
        isinOrTicker: vehicle.isinOrTicker,
        yahooTicker: vehicle.yahooTicker,
        allowArchivedDuplicate: parsed.allowArchivedDuplicate,
        action: "create",
      });

      await repos.vehicles.save(userId, vehicle);

      if (
        parsed.xrayComposition !== undefined &&
        repos.instrumentXraySnapshots !== undefined
      ) {
        const snapshot = buildManualXRaySnapshot({
          userId,
          target: {
            requestedScope: "vehicle",
            requestedTargetId: vehicle.id,
            canonicalScope: "vehicle",
            canonicalTargetId: vehicle.id,
            vehicleId: vehicle.id,
            analysisInstrumentId: null,
            watchlistInstrumentId: null,
            displayName: vehicle.name,
            yahooTicker: vehicle.yahooTicker,
          },
          existing: null,
          input: parsed.xrayComposition,
          nowIso,
        });
        await repos.instrumentXraySnapshots.upsert(userId, snapshot);
      }

      return toVehicleDto(vehicle, vehicle.initialValueCents, false);
    });
  }
}
