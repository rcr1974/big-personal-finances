import { updateVehicle } from "@/domain/entities/Vehicle";
import { ConflictError, NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export interface DeleteValuationRepositories {
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly valuations: Pick<
    ValuationRepository,
    "findByVehicleAndMonth" | "findLatestByVehicle" | "deleteByVehicleAndMonth"
  >;
}

export class DeleteValuationUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteValuationRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<DeleteValuationRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<void> {
    const targetMonthStr = YearMonth.parse(yearMonth).toString();
    const nowIso = this.clock.nowIso();

    await this.unitOfWork.run(async (repos) => {
      const vehicle = await repos.vehicles.findById(userId, vehicleId);
      if (vehicle === null) {
        throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
      }
      if (vehicle.archivedAt !== null) {
        throw new ConflictError(
          "El vehículo está archivado; debe reactivarse antes de eliminar valoraciones.",
          { vehicleId },
        );
      }

      const existing = await repos.valuations.findByVehicleAndMonth(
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

      const latestBefore = await repos.valuations.findLatestByVehicle(
        userId,
        vehicleId,
      );
      const wasLatest =
        latestBefore !== null && latestBefore.yearMonth === targetMonthStr;

      await repos.valuations.deleteByVehicleAndMonth(
        userId,
        vehicleId,
        targetMonthStr,
      );

      if (wasLatest) {
        const latestAfter = await repos.valuations.findLatestByVehicle(
          userId,
          vehicleId,
        );
        const syncedVehicle = updateVehicle(
          vehicle,
          {
            infoUnits: latestAfter?.infoUnits ?? null,
            infoUnitPriceCents: latestAfter?.infoUnitPriceCents ?? null,
          },
          nowIso,
        );
        await repos.vehicles.update(userId, syncedVehicle);
      }
    });
  }
}
