import { and, asc, desc, eq, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  VehicleIdentifierLookup,
  VehicleListFilters,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToVehicle,
  mapVehicleToRow,
} from "@/infrastructure/persistence/drizzle/mappers/vehicle.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import {
  capitalTransactions,
  valuations,
  vehicles,
} from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleVehicleRepository implements VehicleRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(
    userId: string,
    filters: VehicleListFilters = {},
  ): Promise<Vehicle[]> {
    const conditions: SQL[] = [eq(vehicles.userId, userId)];

    if (!(filters.includeArchived ?? false)) {
      conditions.push(isNull(vehicles.archivedAt));
    }

    if (filters.type !== undefined) {
      conditions.push(eq(vehicles.type, filters.type));
    }

    if (filters.institution !== undefined && filters.institution.length > 0) {
      conditions.push(eq(vehicles.institution, filters.institution));
    }

    const rows = await this.db
      .select()
      .from(vehicles)
      .where(and(...conditions))
      .orderBy(
        sql`CASE WHEN ${vehicles.archivedAt} IS NULL THEN 0 ELSE 1 END`,
        sql`LOWER(${vehicles.name})`,
        asc(vehicles.id),
      );

    const mapped = rows.map(mapRowToVehicle);
    const search = filters.search?.trim();

    if (search === undefined || search.length === 0) {
      return mapped;
    }

    const needle = search.toLocaleLowerCase("es-ES");
    return mapped.filter((vehicle) => {
      const nameMatch = vehicle.name
        .toLocaleLowerCase("es-ES")
        .includes(needle);
      const isinMatch =
        vehicle.isinOrTicker !== null &&
        vehicle.isinOrTicker.toLocaleLowerCase("es-ES").includes(needle);
      return nameMatch || isinMatch;
    });
  }

  async findDistinctInstitutions(userId: string): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ institution: vehicles.institution })
      .from(vehicles)
      .where(eq(vehicles.userId, userId))
      .orderBy(sql`LOWER(${vehicles.institution})`, asc(vehicles.institution));

    return rows.map((row) => row.institution);
  }

  async findById(userId: string, id: string): Promise<Vehicle | null> {
    const rows = await this.db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.userId, userId), eq(vehicles.id, id)))
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToVehicle(row) : null;
  }

  async findByIdentifiers(
    userId: string,
    lookup: VehicleIdentifierLookup,
  ): Promise<Vehicle[]> {
    const normalizedIsin = lookup.isinOrTicker?.trim().toUpperCase() ?? "";
    const normalizedTicker = lookup.yahooTicker?.trim().toUpperCase() ?? "";
    const idConditions: SQL[] = [];

    if (normalizedIsin.length > 0) {
      idConditions.push(
        sql`UPPER(TRIM(${vehicles.isinOrTicker})) = ${normalizedIsin}`,
      );
    }
    if (normalizedTicker.length > 0) {
      idConditions.push(
        sql`UPPER(TRIM(${vehicles.yahooTicker})) = ${normalizedTicker}`,
      );
    }

    const firstIdCondition = idConditions[0];
    if (firstIdCondition === undefined) {
      return [];
    }

    const identifierPredicate =
      idConditions.length === 1 ? firstIdCondition : or(...idConditions);
    if (identifierPredicate === undefined) {
      return [];
    }

    const conditions: SQL[] = [
      eq(vehicles.userId, userId),
      identifierPredicate,
    ];

    if (lookup.excludeVehicleId !== undefined) {
      conditions.push(ne(vehicles.id, lookup.excludeVehicleId));
    }

    const rows = await this.db
      .select()
      .from(vehicles)
      .where(and(...conditions))
      .orderBy(
        sql`CASE WHEN ${vehicles.archivedAt} IS NULL THEN 0 ELSE 1 END`,
        sql`LOWER(${vehicles.name})`,
        asc(vehicles.id),
      );

    return rows.map(mapRowToVehicle);
  }

  async save(userId: string, vehicle: Vehicle): Promise<void> {
    await this.db.insert(vehicles).values(mapVehicleToRow(userId, vehicle));
  }

  async update(userId: string, vehicle: Vehicle): Promise<void> {
    await this.db
      .update(vehicles)
      .set({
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
        updatedAt: vehicle.updatedAt,
      })
      .where(and(eq(vehicles.userId, userId), eq(vehicles.id, vehicle.id)));
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(vehicles)
      .where(and(eq(vehicles.userId, userId), eq(vehicles.id, id)));
  }

  async hasHistory(userId: string, id: string): Promise<boolean> {
    const valRows = await this.db
      .select({ id: valuations.id })
      .from(valuations)
      .where(and(eq(valuations.userId, userId), eq(valuations.vehicleId, id)))
      .limit(1);

    if (valRows.length > 0) {
      return true;
    }

    const txRows = await this.db
      .select({ id: capitalTransactions.id })
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          or(
            eq(capitalTransactions.sourceVehicleId, id),
            eq(capitalTransactions.targetVehicleId, id),
          ),
        ),
      )
      .limit(1);

    return txRows.length > 0;
  }

  async getHistoryVehicleIds(userId: string): Promise<Set<string>> {
    const [valRows, txRows] = await Promise.all([
      this.db
        .selectDistinct({ vehicleId: valuations.vehicleId })
        .from(valuations)
        .where(eq(valuations.userId, userId)),
      this.db
        .select({
          sourceVehicleId: capitalTransactions.sourceVehicleId,
          targetVehicleId: capitalTransactions.targetVehicleId,
        })
        .from(capitalTransactions)
        .where(eq(capitalTransactions.userId, userId)),
    ]);

    const result = new Set<string>();
    for (const row of valRows) {
      result.add(row.vehicleId);
    }
    for (const row of txRows) {
      if (row.sourceVehicleId !== null) {
        result.add(row.sourceVehicleId);
      }
      if (row.targetVehicleId !== null) {
        result.add(row.targetVehicleId);
      }
    }

    return result;
  }

  async getCurrentValueCents(userId: string, id: string): Promise<number> {
    const vehicleRows = await this.db
      .select({ initialValueCents: vehicles.initialValueCents })
      .from(vehicles)
      .where(and(eq(vehicles.userId, userId), eq(vehicles.id, id)))
      .limit(1);

    const vehicleRow = vehicleRows[0];
    if (vehicleRow === undefined) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId: id });
    }

    const latestValuationRows = await this.db
      .select({ totalValueCents: valuations.totalValueCents })
      .from(valuations)
      .where(and(eq(valuations.userId, userId), eq(valuations.vehicleId, id)))
      .orderBy(desc(valuations.yearMonth))
      .limit(1);

    return (
      latestValuationRows[0]?.totalValueCents ?? vehicleRow.initialValueCents
    );
  }

  async getCurrentValuesMap(userId: string): Promise<Map<string, number>> {
    const [vehicleRows, valuationRows] = await Promise.all([
      this.db
        .select({
          id: vehicles.id,
          initialValueCents: vehicles.initialValueCents,
        })
        .from(vehicles)
        .where(eq(vehicles.userId, userId)),
      this.db
        .select({
          vehicleId: valuations.vehicleId,
          yearMonth: valuations.yearMonth,
          totalValueCents: valuations.totalValueCents,
        })
        .from(valuations)
        .where(eq(valuations.userId, userId))
        .orderBy(desc(valuations.yearMonth)),
    ]);

    const latestByVehicle = new Map<string, number>();
    for (const row of valuationRows) {
      if (!latestByVehicle.has(row.vehicleId)) {
        latestByVehicle.set(row.vehicleId, row.totalValueCents);
      }
    }

    const valuesMap = new Map<string, number>();
    for (const v of vehicleRows) {
      valuesMap.set(v.id, latestByVehicle.get(v.id) ?? v.initialValueCents);
    }

    return valuesMap;
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(vehicles).where(eq(vehicles.userId, userId));
  }

  async insertMany(userId: string, items: readonly Vehicle[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((vehicle) => mapVehicleToRow(userId, vehicle));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(vehicles).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(vehicles)
      .where(eq(vehicles.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
