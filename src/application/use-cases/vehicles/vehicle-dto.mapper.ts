import type { Vehicle } from "@/domain/entities/Vehicle";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";

export function toVehicleDto(
  vehicle: Vehicle,
  currentValueCents: number,
  hasHistory: boolean,
): VehicleDto {
  return {
    id: vehicle.id,
    name: vehicle.name,
    isinOrTicker: vehicle.isinOrTicker,
    yahooTicker: vehicle.yahooTicker,
    type: vehicle.type,
    institution: vehicle.institution,
    initialValueCents: vehicle.initialValueCents,
    currentValueCents,
    startMonth: vehicle.startMonth,
    infoUnits: vehicle.infoUnits,
    infoUnitPriceCents: vehicle.infoUnitPriceCents,
    infoUpdatedAt: vehicle.infoUpdatedAt,
    bucketKey: vehicle.bucketKey,
    kidRiskLevel: vehicle.kidRiskLevel,
    hasHistory,
    archivedAt: vehicle.archivedAt,
    createdAt: vehicle.createdAt,
    updatedAt: vehicle.updatedAt,
  };
}
