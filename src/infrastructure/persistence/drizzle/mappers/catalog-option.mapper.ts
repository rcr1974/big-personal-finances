import type { CatalogOption } from "@/domain/entities/CatalogOption";
import type { catalogOptions } from "@/infrastructure/persistence/drizzle/schema";

export type CatalogOptionRow = typeof catalogOptions.$inferSelect;
export type NewCatalogOptionRow = typeof catalogOptions.$inferInsert;

export function mapRowToCatalogOption(row: CatalogOptionRow): CatalogOption {
  return {
    id: row.id,
    userId: row.userId,
    catalogType: row.catalogType,
    key: row.key,
    label: row.label,
    normalizedLabel: row.normalizedLabel,
    shortLabel: row.shortLabel,
    sortOrder: row.sortOrder,
    isSystem: row.isSystem,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapCatalogOptionToRow(
  userId: string,
  option: CatalogOption,
): NewCatalogOptionRow {
  return {
    id: option.id,
    userId,
    catalogType: option.catalogType,
    key: option.key,
    label: option.label,
    normalizedLabel: option.normalizedLabel,
    shortLabel: option.shortLabel,
    sortOrder: option.sortOrder,
    isSystem: option.isSystem,
    isActive: option.isActive,
    createdAt: option.createdAt,
    updatedAt: option.updatedAt,
  };
}
