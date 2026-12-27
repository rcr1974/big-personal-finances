import { archiveVehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { VehicleRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { Money } from "@/domain/value-objects/Money";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";

export interface ArchiveVehicleRepositories {
  readonly vehicles: Pick<
    VehicleRepository,
    "findById" | "getCurrentValueCents" | "update" | "hasHistory"
  >;
}

export class ArchiveVehicleUseCase {
  private readonly unitOfWork: UnitOfWork<ArchiveVehicleRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ArchiveVehicleRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string, vehicleId: string): Promise<VehicleDto> {
    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.vehicles.findById(userId, vehicleId);

      if (existing === null) {
        throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
      }

      const currentValueCents = await repos.vehicles.getCurrentValueCents(
        userId,
        vehicleId,
      );
      const currentValue = Money.fromCents(currentValueCents);

      const archived = archiveVehicle(
        existing,
        currentValue,
        this.clock.nowIso(),
      );

      if (existing.archivedAt === null) {
        await repos.vehicles.update(userId, archived);
      }

      const hasHistory = await repos.vehicles.hasHistory(userId, vehicleId);

      return toVehicleDto(archived, currentValue.cents, hasHistory);
    });
  }
}
