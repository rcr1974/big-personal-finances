import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { CatalogType } from "@/shared/contracts/catalog-options.contract";

export function createCatalogOptionsTable(defaultUserId: string) {
  const catalogOptions = sqliteTable(
    "catalog_options",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      catalogType: text("catalog_type").$type<CatalogType>().notNull(),
      key: text("key").notNull(),
      label: text("label").notNull(),
      normalizedLabel: text("normalized_label").notNull(),
      shortLabel: text("short_label").notNull(),
      sortOrder: integer("sort_order").notNull().default(0),
      isSystem: integer("is_system", { mode: "boolean" })
        .notNull()
        .default(false),
      isActive: integer("is_active", { mode: "boolean" })
        .notNull()
        .default(true),
      createdAt: text("created_at").notNull(),
      updatedAt: text("updated_at").notNull(),
    },
    (table) => [
      uniqueIndex("catalog_options_user_type_key_idx").on(
        table.userId,
        table.catalogType,
        table.key,
      ),
      uniqueIndex("catalog_options_user_type_label_idx").on(
        table.userId,
        table.catalogType,
        table.normalizedLabel,
      ),
    ],
  );

  return { catalogOptions };
}
