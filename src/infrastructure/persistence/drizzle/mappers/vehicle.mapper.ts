import type { Vehicle } from "@/domain/entities/Vehicle";
import type { vehicles } from "@/infrastructure/persistence/drizzle/schema";

export type VehicleRow = typeof vehicles.$inferSelect;
export type NewVehicleRow = typeof vehicles.$inferInsert;

export function mapRowToVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    isinOrTicker: row.isinOrTicker,
    yahooTicker: row.yahooTicker,
    type: row.type,
    institution: row.institution,
    initialValueCents: row.initialValueCents,
    startMonth: row.startMonth,
    infoUnits: row.infoUnits,
    infoUnitPriceCents: row.infoUnitPriceCents,
    infoUpdatedAt: row.infoUpdatedAt,
    bucketKey: row.bucketKey,
    kidRiskLevel: row.kidRiskLevel,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapVehicleToRow(
  userId: string,
  vehicle: Vehicle,
): NewVehicleRow {
  return {
    id: vehicle.id,
    userId,
    name: vehicle.name,
    isinOrTicker: vehicle.isinOrTicker,
    yahooTicker: vehicle.yahooTicker,
    type: vehicle.type,
    institution: vehicle.institution,
    initialValueCents: vehicle.initialValueCents,
    startMonth: vehicle.startMonth,
    infoUnits: vehicle.infoUnits,
    infoUnitPriceCents: vehicle.infoUnitPriceCents,
    infoUpdatedAt: vehicle.infoUpdatedAt,
    bucketKey: vehicle.bucketKey,
    kidRiskLevel: vehicle.kidRiskLevel,
    archivedAt: vehicle.archivedAt,
    createdAt: vehicle.createdAt,
    updatedAt: vehicle.updatedAt,
  };
}
