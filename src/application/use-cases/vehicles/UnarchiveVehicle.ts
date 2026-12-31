import { unarchiveVehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { VehicleRepository } from "@/domain/ports/repositories";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";
import { assertNoDuplicateVehicleIdentifiers } from "@/application/use-cases/vehicles/vehicle-duplicate.helpers";

export class UnarchiveVehicleUseCase {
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

    const unarchived = unarchiveVehicle(existing, this.clock.nowIso());

    if (existing.archivedAt !== null) {
      await assertNoDuplicateVehicleIdentifiers({
        repo: this.vehicleRepository,
        userId,
        isinOrTicker: existing.isinOrTicker,
        yahooTicker: existing.yahooTicker,
        excludeVehicleId: existing.id,
        action: "unarchive",
      });
      await this.vehicleRepository.update(userId, unarchived);
    }

    const [currentValueCents, hasHistory] = await Promise.all([
      this.vehicleRepository.getCurrentValueCents(userId, vehicleId),
      this.vehicleRepository.hasHistory(userId, vehicleId),
    ]);

    return toVehicleDto(unarchived, currentValueCents, hasHistory);
  }
}
