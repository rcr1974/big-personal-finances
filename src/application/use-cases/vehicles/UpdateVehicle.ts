import { updateVehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { VehicleRepository } from "@/domain/ports/repositories";
import {
  UpdateVehicleInputSchema,
  type UpdateVehicleInput,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";

export class UpdateVehicleUseCase {
  private readonly vehicleRepository: VehicleRepository;
  private readonly clock: Clock;

  constructor(vehicleRepository: VehicleRepository, clock: Clock) {
    this.vehicleRepository = vehicleRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    vehicleId: string,
    input: UpdateVehicleInput,
  ): Promise<VehicleDto> {
    const parsed = UpdateVehicleInputSchema.parse(input);
    const existing = await this.vehicleRepository.findById(userId, vehicleId);

    if (existing === null) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
    }

    const updated = updateVehicle(existing, parsed, this.clock.nowIso());
    await this.vehicleRepository.update(userId, updated);

    const [currentValueCents, hasHistory] = await Promise.all([
      this.vehicleRepository.getCurrentValueCents(userId, vehicleId),
      this.vehicleRepository.hasHistory(userId, vehicleId),
    ]);

    return toVehicleDto(updated, currentValueCents, hasHistory);
  }
}
