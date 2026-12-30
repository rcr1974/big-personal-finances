import { and, eq, sql } from "drizzle-orm";
import {
  sortCatalogOptions,
  type CatalogOption,
} from "@/domain/entities/CatalogOption";
import { ValidationError } from "@/domain/errors/DomainError";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapCatalogOptionToRow,
  mapRowToCatalogOption,
} from "@/infrastructure/persistence/drizzle/mappers/catalog-option.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import {
  accounts,
  analysisInstruments,
  annualGoals,
  catalogOptions,
  vehicles,
  watchlistInstruments,
} from "@/infrastructure/persistence/drizzle/schema";
import type { CatalogType } from "@/shared/contracts/catalog-options.contract";

function addCount(map: Map<string, number>, key: string, delta: number): void {
  if (delta <= 0) {
    return;
  }
  map.set(key, (map.get(key) ?? 0) + delta);
}

function parseGoalScopeKeys(scopeIdsJson: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(scopeIdsJson);
  } catch {
    throw new ValidationError("El campo scope_ids_json almacenado es inválido.");
  }

  if (
    !Array.isArray(parsed) ||
    !parsed.every((item): item is string => typeof item === "string")
  ) {
    throw new ValidationError(
      "El campo scope_ids_json debe ser un array JSON de cadenas.",
    );
  }

  return parsed;
}

export class DrizzleCatalogOptionRepository implements CatalogOptionRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<CatalogOption[]> {
    const rows = await this.db
      .select()
      .from(catalogOptions)
      .where(eq(catalogOptions.userId, userId));

    return sortCatalogOptions(rows.map(mapRowToCatalogOption));
  }

  async findByCatalogType(
    userId: string,
    catalogType: CatalogType,
  ): Promise<CatalogOption[]> {
    const rows = await this.db
      .select()
      .from(catalogOptions)
      .where(
        and(
          eq(catalogOptions.userId, userId),
          eq(catalogOptions.catalogType, catalogType),
        ),
      );

    return sortCatalogOptions(rows.map(mapRowToCatalogOption));
  }

  async findById(userId: string, id: string): Promise<CatalogOption | null> {
    const rows = await this.db
      .select()
      .from(catalogOptions)
      .where(
        and(eq(catalogOptions.userId, userId), eq(catalogOptions.id, id)),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToCatalogOption(row) : null;
  }

  async findByKey(
    userId: string,
    catalogType: CatalogType,
    key: string,
  ): Promise<CatalogOption | null> {
    const rows = await this.db
      .select()
      .from(catalogOptions)
      .where(
        and(
          eq(catalogOptions.userId, userId),
          eq(catalogOptions.catalogType, catalogType),
          eq(catalogOptions.key, key),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToCatalogOption(row) : null;
  }

  async save(userId: string, option: CatalogOption): Promise<void> {
    await this.db
      .insert(catalogOptions)
      .values(mapCatalogOptionToRow(userId, option));
  }

  async update(userId: string, option: CatalogOption): Promise<void> {
    await this.db
      .update(catalogOptions)
      .set({
        label: option.label,
        normalizedLabel: option.normalizedLabel,
        shortLabel: option.shortLabel,
        sortOrder: option.sortOrder,
        isActive: option.isActive,
        updatedAt: option.updatedAt,
      })
      .where(
        and(eq(catalogOptions.userId, userId), eq(catalogOptions.id, option.id)),
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(catalogOptions)
      .where(
        and(eq(catalogOptions.userId, userId), eq(catalogOptions.id, id)),
      );
  }

  async insertMany(
    userId: string,
    items: readonly CatalogOption[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) => mapCatalogOptionToRow(userId, item));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(catalogOptions).values(batch);
    }
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(catalogOptions)
      .where(eq(catalogOptions.userId, userId));
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(catalogOptions)
      .where(eq(catalogOptions.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }

  async countUsagesByKey(
    userId: string,
    catalogType: CatalogType,
  ): Promise<ReadonlyMap<string, number>> {
    if (catalogType === "account_type") {
      return this.countAccountTypeUsages(userId);
    }
    return this.countVehicleTypeUsages(userId);
  }

  private async countAccountTypeUsages(
    userId: string,
  ): Promise<ReadonlyMap<string, number>> {
    const counts = new Map<string, number>();
    const accountRows = await this.db
      .select({
        type: accounts.type,
        count: sql<number>`COUNT(*)`,
      })
      .from(accounts)
      .where(eq(accounts.userId, userId))
      .groupBy(accounts.type);

    for (const row of accountRows) {
      addCount(counts, row.type, Number(row.count));
    }
    return counts;
  }

  private async countVehicleTypeUsages(
    userId: string,
  ): Promise<ReadonlyMap<string, number>> {
    const counts = new Map<string, number>();
    const [vehicleRows, analysisRows, watchlistRows, goalRows] =
      await Promise.all([
        this.db
          .select({ type: vehicles.type, count: sql<number>`COUNT(*)` })
          .from(vehicles)
          .where(eq(vehicles.userId, userId))
          .groupBy(vehicles.type),
        this.db
          .select({
            type: analysisInstruments.type,
            count: sql<number>`COUNT(*)`,
          })
          .from(analysisInstruments)
          .where(eq(analysisInstruments.userId, userId))
          .groupBy(analysisInstruments.type),
        this.db
          .select({
            type: watchlistInstruments.type,
            count: sql<number>`COUNT(*)`,
          })
          .from(watchlistInstruments)
          .where(eq(watchlistInstruments.userId, userId))
          .groupBy(watchlistInstruments.type),
        this.db
          .select({ scopeIdsJson: annualGoals.scopeIdsJson })
          .from(annualGoals)
          .where(
            and(
              eq(annualGoals.userId, userId),
              eq(annualGoals.scope, "vehicle_types"),
            ),
          ),
      ]);

    for (const row of vehicleRows) {
      addCount(counts, row.type, Number(row.count));
    }
    for (const row of analysisRows) {
      if (row.type !== "index") {
        addCount(counts, row.type, Number(row.count));
      }
    }
    for (const row of watchlistRows) {
      if (row.type !== "index") {
        addCount(counts, row.type, Number(row.count));
      }
    }
    for (const row of goalRows) {
      for (const key of parseGoalScopeKeys(row.scopeIdsJson)) {
        addCount(counts, key, 1);
      }
    }
    return counts;
  }
}
