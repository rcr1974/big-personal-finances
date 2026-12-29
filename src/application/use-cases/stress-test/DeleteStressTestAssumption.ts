import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  StressTestAssumptionRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { UuidParamSchema } from "@/shared/contracts/common.contract";

export interface DeleteStressTestAssumptionDeps {
  readonly vehicleRepository: Pick<VehicleRepository, "findById">;
  readonly assumptionRepository: Pick<
    StressTestAssumptionRepository,
    "deleteByVehicleId"
  >;
}

export class DeleteStressTestAssumptionUseCase {
  private readonly deps: DeleteStressTestAssumptionDeps;

  constructor(deps: DeleteStressTestAssumptionDeps) {
    this.deps = deps;
  }

  async execute(userId: string, vehicleId: string): Promise<void> {
    const validVehicleId = UuidParamSchema.parse(vehicleId);

    const vehicle = await this.deps.vehicleRepository.findById(
      userId,
      validVehicleId,
    );
    if (vehicle === null) {
      throw new NotFoundError("Vehículo no encontrado.", {
        vehicleId: validVehicleId,
      });
    }

    await this.deps.assumptionRepository.deleteByVehicleId(
      userId,
      validVehicleId,
    );
  }
}
