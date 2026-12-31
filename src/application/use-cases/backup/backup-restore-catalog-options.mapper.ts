import {
  normalizeCatalogLabel,
  sortCatalogOptions,
  type CatalogOption,
} from "@/domain/entities/CatalogOption";
import { buildDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredCatalogOptions {
  readonly catalogOptions: CatalogOption[];
}

export function mapCatalogOptionsBackupEntities(
  backup: BackupFileDto,
  userId: string,
  nowIso: string,
): RestoredCatalogOptions {
  if (
    backup.schemaVersion !== 8 &&
    backup.schemaVersion !== 9 &&
    backup.schemaVersion !== 10 &&
    backup.schemaVersion !== 11
  ) {
    return {
      catalogOptions: buildDefaultCatalogOptions(userId, nowIso),
    };
  }

  const catalogOptions: CatalogOption[] = sortCatalogOptions(
    backup.data.catalogOptions.map((item) => {
      const trimmedLabel = item.label.trim();
      return {
        id: item.id,
        userId,
        catalogType: item.catalogType,
        key: item.key,
        label: trimmedLabel,
        normalizedLabel: normalizeCatalogLabel(trimmedLabel),
        shortLabel: item.shortLabel.trim(),
        sortOrder: item.sortOrder,
        isSystem: item.isSystem,
        isActive: item.isActive,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    }),
  );

  return { catalogOptions };
}
