import type { CatalogOption } from "@/domain/entities/CatalogOption";
import type { CatalogType } from "@/shared/contracts/catalog-options.contract";

export interface CatalogOptionRepository {
  findAll(userId: string): Promise<CatalogOption[]>;
  findByCatalogType(
    userId: string,
    catalogType: CatalogType,
  ): Promise<CatalogOption[]>;
  findById(userId: string, id: string): Promise<CatalogOption | null>;
  findByKey(
    userId: string,
    catalogType: CatalogType,
    key: string,
  ): Promise<CatalogOption | null>;
  save(userId: string, option: CatalogOption): Promise<void>;
  update(userId: string, option: CatalogOption): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  insertMany(userId: string, items: readonly CatalogOption[]): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  countByUser(userId: string): Promise<number>;
  countUsagesByKey(
    userId: string,
    catalogType: CatalogType,
  ): Promise<ReadonlyMap<string, number>>;
}
