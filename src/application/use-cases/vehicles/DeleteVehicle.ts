import { HistoryExistsError, NotFoundError } from "@/domain/errors/DomainError";
import type { VehicleRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";

export interface DeleteVehicleRepositories {
  readonly vehicles: Pick<
    VehicleRepository,
    "findById" | "hasHistory" | "delete"
  >;
}

export class DeleteVehicleUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteVehicleRepositories>;

  constructor(unitOfWork: UnitOfWork<DeleteVehicleRepositories>) {
    this.unitOfWork = unitOfWork;
  }

  async execute(userId: string, vehicleId: string): Promise<void> {
    await this.unitOfWork.run(async (repos) => {
      const existing = await repos.vehicles.findById(userId, vehicleId);

      if (existing === null) {
        throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
      }

      const hasHistory = await repos.vehicles.hasHistory(userId, vehicleId);

      if (hasHistory) {
        throw new HistoryExistsError(
          "No se puede eliminar un vehículo con historial. Lleva su valor a 0,00 € y archívalo.",
          { vehicleId },
        );
      }

      await repos.vehicles.delete(userId, vehicleId);
    });
  }
}
