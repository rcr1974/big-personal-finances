import { z } from "zod";
import {
  CatalogKeySchema,
  CatalogTypeSchema,
  MAX_CATALOG_LABEL_LENGTH,
  MAX_CATALOG_OPTIONS_PER_TYPE,
  MAX_CATALOG_SHORT_LABEL_LENGTH,
} from "./catalog-options.contract";
import { UuidParamSchema } from "./common.contract";

export const BACKUP_CATALOG_OPTIONS_MAX = MAX_CATALOG_OPTIONS_PER_TYPE * 2;

export const BackupCatalogOptionSchema = z.object({
  id: UuidParamSchema,
  catalogType: CatalogTypeSchema,
  key: CatalogKeySchema,
  label: z.string().trim().min(1).max(MAX_CATALOG_LABEL_LENGTH),
  shortLabel: z.string().trim().min(1).max(MAX_CATALOG_SHORT_LABEL_LENGTH),
  sortOrder: z.number().int().min(0).max(10_000),
  isSystem: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type BackupCatalogOptionDto = z.infer<typeof BackupCatalogOptionSchema>;
