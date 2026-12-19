import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export class DeleteValuationUseCase {
  private readonly vehicleRepository: Pick<VehicleRepository, "findById">;
  private readonly valuationRepository: Pick<
    ValuationRepository,
    "findByVehicleAndMonth" | "deleteByVehicleAndMonth"
  >;

  constructor(
    vehicleRepository: Pick<VehicleRepository, "findById">,
    valuationRepository: Pick<
      ValuationRepository,
      "findByVehicleAndMonth" | "deleteByVehicleAndMonth"
    >,
  ) {
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
  }

  async execute(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<void> {
    const targetMonthStr = YearMonth.parse(yearMonth).toString();

    const vehicle = await this.vehicleRepository.findById(userId, vehicleId);
    if (vehicle === null) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
    }

    const existing = await this.valuationRepository.findByVehicleAndMonth(
      userId,
      vehicleId,
      targetMonthStr,
    );
    if (existing === null) {
      throw new NotFoundError("Valoración no encontrada.", {
        vehicleId,
        yearMonth: targetMonthStr,
      });
    }

    await this.valuationRepository.deleteByVehicleAndMonth(
      userId,
      vehicleId,
      targetMonthStr,
    );
  }
}
