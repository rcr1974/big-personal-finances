import { buildManualXRaySnapshot } from "@/application/use-cases/enrichment/xray-canonical-target.helpers";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";
import { assertNoDuplicateVehicleIdentifiers } from "@/application/use-cases/vehicles/vehicle-duplicate.helpers";
import { updateVehicle, type Vehicle } from "@/domain/entities/Vehicle";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  CapitalTransactionRepository,
  InstrumentXRaySnapshotRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  UpdateVehicleInputSchema,
  type UpdateVehicleInput,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";

export interface UpdateVehicleRepositories {
  readonly vehicles: Pick<
    VehicleRepository,
    | "findById"
    | "findByIdentifiers"
    | "update"
    | "getCurrentValueCents"
    | "hasHistory"
  >;
  readonly valuations: Pick<ValuationRepository, "findByVehicle">;
  readonly transactions: Pick<CapitalTransactionRepository, "findByVehicle">;
  readonly instrumentXraySnapshots?:
    | Pick<
        InstrumentXRaySnapshotRepository,
        "findByScopeAndInstrumentId" | "upsert"
      >
    | undefined;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

function assertArchivedVehicleMutableFields(
  existing: Vehicle,
  parsed: ReturnType<typeof UpdateVehicleInputSchema.parse>,
): void {
  if (existing.archivedAt === null) {
    return;
  }
  const changesValue =
    parsed.initialValueCents !== undefined &&
    parsed.initialValueCents !== existing.initialValueCents;
  const changesStartMonth =
    parsed.startMonth !== undefined &&
    parsed.startMonth !== existing.startMonth;

  if (changesValue || changesStartMonth) {
    throw new ConflictError(
      "No se puede modificar el valor inicial ni el mes de inicio de un vehículo archivado. Reactívalo primero.",
      { vehicleId: existing.id, archivedAt: existing.archivedAt },
    );
  }
}

async function assertVehicleStartMonthDoesNotHideHistory(
  repos: UpdateVehicleRepositories,
  userId: string,
  existing: Vehicle,
  nextStartMonth: string | undefined,
): Promise<void> {
  if (nextStartMonth === undefined) {
    return;
  }
  const nextYm = YearMonth.parse(nextStartMonth);
  const currentYm = YearMonth.parse(existing.startMonth);
  if (!nextYm.isAfter(currentYm)) {
    return;
  }

  const [valuations, transactions] = await Promise.all([
    repos.valuations.findByVehicle(userId, existing.id),
    repos.transactions.findByVehicle(userId, existing.id),
  ]);

  const earliestHiddenVal = valuations.find(
    (val) => val.yearMonth < nextStartMonth,
  );
  if (earliestHiddenVal !== undefined) {
    throw new ConflictError(
      "No se puede adelantar el mes de inicio por encima de valoraciones ya registradas.",
      {
        vehicleId: existing.id,
        startMonth: nextStartMonth,
        existingValuationYearMonth: earliestHiddenVal.yearMonth,
      },
    );
  }

  const earliestHiddenTx = transactions.find(
    (tx) => tx.yearMonth < nextStartMonth,
  );
  if (earliestHiddenTx !== undefined) {
    throw new ConflictError(
      "No se puede adelantar el mes de inicio por encima de movimientos de capital ya registrados.",
      {
        vehicleId: existing.id,
        startMonth: nextStartMonth,
        existingTransactionYearMonth: earliestHiddenTx.yearMonth,
      },
    );
  }
}

export class UpdateVehicleUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateVehicleRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateVehicleRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    vehicleId: string,
    input: UpdateVehicleInput,
  ): Promise<VehicleDto> {
    const parsed = UpdateVehicleInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.vehicles.findById(userId, vehicleId);

      if (existing === null) {
        throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
      }

      assertArchivedVehicleMutableFields(existing, parsed);
      await assertVehicleStartMonthDoesNotHideHistory(
        repos,
        userId,
        existing,
        parsed.startMonth,
      );

      if (parsed.type !== undefined) {
        await assertCatalogKeyAllowed({
          repo: repos.catalogOptions,
          userId,
          catalogType: "vehicle_type",
          key: parsed.type,
          nowIso,
          allowedInactiveKeys: new Set([existing.type]),
        });
      }

      const updated = updateVehicle(existing, parsed, nowIso);

      const isinToValidate =
        updated.isinOrTicker !== existing.isinOrTicker
          ? updated.isinOrTicker
          : null;
      const tickerToValidate =
        updated.yahooTicker !== existing.yahooTicker
          ? updated.yahooTicker
          : null;

      if (isinToValidate !== null || tickerToValidate !== null) {
        await assertNoDuplicateVehicleIdentifiers({
          repo: repos.vehicles,
          userId,
          isinOrTicker: isinToValidate,
          yahooTicker: tickerToValidate,
          excludeVehicleId: existing.id,
          allowArchivedDuplicate: parsed.allowArchivedDuplicate,
          action: "update",
        });
      }

      await repos.vehicles.update(userId, updated);

      if (
        parsed.xrayComposition !== undefined &&
        repos.instrumentXraySnapshots !== undefined
      ) {
        const existingSnap =
          await repos.instrumentXraySnapshots.findByScopeAndInstrumentId(
            userId,
            "vehicle",
            updated.id,
          );
        const snapshot = buildManualXRaySnapshot({
          userId,
          target: {
            requestedScope: "vehicle",
            requestedTargetId: updated.id,
            canonicalScope: "vehicle",
            canonicalTargetId: updated.id,
            vehicleId: updated.id,
            analysisInstrumentId: null,
            watchlistInstrumentId: null,
            displayName: updated.name,
            yahooTicker: updated.yahooTicker,
          },
          existing: existingSnap,
          input: parsed.xrayComposition,
          nowIso,
        });
        await repos.instrumentXraySnapshots.upsert(userId, snapshot);
      }

      const [currentValueCents, hasHistory] = await Promise.all([
        repos.vehicles.getCurrentValueCents(userId, vehicleId),
        repos.vehicles.hasHistory(userId, vehicleId),
      ]);

      return toVehicleDto(updated, currentValueCents, hasHistory);
    });
  }
}
