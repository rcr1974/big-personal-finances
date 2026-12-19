import { createValuation } from "@/domain/entities/Valuation";
import { updateVehicle } from "@/domain/entities/Vehicle";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  UpsertValuationInputSchema,
  type UpsertValuationInput,
  type ValuationDto,
} from "@/shared/contracts/portfolio.contract";

export interface UpsertValuationRepositories {
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly valuations: Pick<
    ValuationRepository,
    | "findByVehicle"
    | "findByVehicleAndMonth"
    | "findLatestByVehicle"
    | "upsert"
  >;
}

export class UpsertValuationUseCase {
  private readonly unitOfWork: UnitOfWork<UpsertValuationRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpsertValuationRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    vehicleId: string,
    yearMonth: string,
    input: UpsertValuationInput,
  ): Promise<ValuationDto> {
    const targetMonth = YearMonth.parse(yearMonth);
    const targetMonthStr = targetMonth.toString();
    const parsed = UpsertValuationInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const vehicle = await repos.vehicles.findById(userId, vehicleId);
      if (vehicle === null) {
        throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
      }
      if (vehicle.archivedAt !== null) {
        throw new ConflictError(
          "El vehículo está archivado; debe reactivarse antes de registrar o editar valoraciones.",
          { vehicleId },
        );
      }

      const startMonth = YearMonth.parse(vehicle.startMonth);
      if (targetMonth.isBefore(startMonth)) {
        throw new ValidationError(
          "No se puede registrar una valoración anterior al mes de inicio del vehículo.",
          {
            vehicleId,
            yearMonth: targetMonthStr,
            startMonth: vehicle.startMonth,
          },
        );
      }

      const existing = await repos.valuations.findByVehicleAndMonth(
        userId,
        vehicleId,
        targetMonthStr,
      );

      const valuation = createValuation({
        id: existing?.id ?? crypto.randomUUID(),
        userId,
        vehicleId,
        yearMonth: targetMonthStr,
        totalValueCents: parsed.totalValueCents,
        infoUnits: parsed.infoUnits,
        infoUnitPriceCents: parsed.infoUnitPriceCents,
        nowIso,
      });

      await repos.valuations.upsert(userId, valuation);

      const latest = await repos.valuations.findLatestByVehicle(
        userId,
        vehicleId,
      );

      if (latest !== null && latest.yearMonth === targetMonthStr) {
        const syncedVehicle = updateVehicle(
          vehicle,
          {
            infoUnits: valuation.infoUnits,
            infoUnitPriceCents: valuation.infoUnitPriceCents,
          },
          nowIso,
        );
        await repos.vehicles.update(userId, syncedVehicle);
      }

      const allVehicleValuations = await repos.valuations.findByVehicle(
        userId,
        vehicleId,
      );
      const previous = allVehicleValuations.find(
        (item) => item.yearMonth < targetMonthStr,
      );

      let monthlyChangeCents: number | null = null;
      let monthlyChangeRatio: number | null = null;

      if (previous !== undefined) {
        const currentMoney = Money.fromCents(valuation.totalValueCents);
        const previousMoney = Money.fromCents(previous.totalValueCents);
        const diff = currentMoney.subtract(previousMoney);
        monthlyChangeCents = diff.cents;
        monthlyChangeRatio = diff.ratioTo(previousMoney);
      }

      return {
        id: valuation.id,
        vehicleId: valuation.vehicleId,
        yearMonth: valuation.yearMonth,
        totalValueCents: valuation.totalValueCents,
        infoUnits: valuation.infoUnits,
        infoUnitPriceCents: valuation.infoUnitPriceCents,
        monthlyChangeCents,
        monthlyChangeRatio,
        updatedAt: valuation.updatedAt,
      };
    });
  }
}
