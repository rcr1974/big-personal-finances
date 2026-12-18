import { archiveVehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { VehicleRepository } from "@/domain/ports/repositories";
import { Money } from "@/domain/value-objects/Money";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";

export class ArchiveVehicleUseCase {
  private readonly vehicleRepository: VehicleRepository;
  private readonly clock: Clock;

  constructor(vehicleRepository: VehicleRepository, clock: Clock) {
    this.vehicleRepository = vehicleRepository;
    this.clock = clock;
  }

  async execute(userId: string, vehicleId: string): Promise<VehicleDto> {
    const existing = await this.vehicleRepository.findById(userId, vehicleId);

    if (existing === null) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
    }

    const currentValueCents =
      await this.vehicleRepository.getCurrentValueCents(userId, vehicleId);
    const currentValue = Money.fromCents(currentValueCents);

    const archived = archiveVehicle(
      existing,
      currentValue,
      this.clock.nowIso(),
    );

    if (existing.archivedAt === null) {
      await this.vehicleRepository.update(userId, archived);
    }

    const hasHistory = await this.vehicleRepository.hasHistory(
      userId,
      vehicleId,
    );

    return toVehicleDto(archived, currentValue.cents, hasHistory);
  }
}
