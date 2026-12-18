import { HistoryExistsError, NotFoundError } from "@/domain/errors/DomainError";
import type { VehicleRepository } from "@/domain/ports/repositories";

export class DeleteVehicleUseCase {
  private readonly vehicleRepository: VehicleRepository;

  constructor(vehicleRepository: VehicleRepository) {
    this.vehicleRepository = vehicleRepository;
  }

  async execute(userId: string, vehicleId: string): Promise<void> {
    const existing = await this.vehicleRepository.findById(userId, vehicleId);

    if (existing === null) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
    }

    const hasHistory = await this.vehicleRepository.hasHistory(
      userId,
      vehicleId,
    );

    if (hasHistory) {
      throw new HistoryExistsError(
        "No se puede eliminar un vehículo con historial. Lleva su valor a 0,00 € y archívalo.",
        { vehicleId },
      );
    }

    await this.vehicleRepository.delete(userId, vehicleId);
  }
}
