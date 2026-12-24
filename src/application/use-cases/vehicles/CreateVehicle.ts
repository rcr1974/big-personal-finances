import { createVehicle } from "@/domain/entities/Vehicle";
import type { Clock } from "@/domain/ports/Clock";
import type { VehicleRepository } from "@/domain/ports/repositories";
import {
  CreateVehicleInputSchema,
  type CreateVehicleInput,
  type VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";

export class CreateVehicleUseCase {
  private readonly vehicleRepository: VehicleRepository;
  private readonly clock: Clock;

  constructor(vehicleRepository: VehicleRepository, clock: Clock) {
    this.vehicleRepository = vehicleRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateVehicleInput,
  ): Promise<VehicleDto> {
    const parsed = CreateVehicleInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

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

    await this.vehicleRepository.save(userId, vehicle);

    return toVehicleDto(vehicle, vehicle.initialValueCents, false);
  }
}
