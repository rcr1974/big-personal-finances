import {
  sortCatalogOptions,
  type CatalogOption,
} from "@/domain/entities/CatalogOption";
import { ValidationError } from "@/domain/errors/DomainError";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import { buildMissingDefaultCatalogOptions } from "@/domain/services/CatalogOptionSeed";
import type {
  CatalogOptionDto,
  CatalogType,
} from "@/shared/contracts/catalog-options.contract";

export type CatalogOptionSeedRepo = Pick<
  CatalogOptionRepository,
  "findAll" | "insertMany"
>;

export interface CatalogLabelMaps {
  readonly accountTypeLabels: ReadonlyMap<string, string>;
  readonly vehicleTypeLabels: ReadonlyMap<string, string>;
  readonly vehicleTypeShortLabels: ReadonlyMap<string, string>;
}

export async function ensureCatalogOptionsSeeded(
  repo: CatalogOptionSeedRepo,
  userId: string,
  nowIso: string,
): Promise<CatalogOption[]> {
  const existing = await repo.findAll(userId);
  const missing = buildMissingDefaultCatalogOptions(userId, existing, nowIso);
  if (missing.length === 0) {
    return existing;
  }

  await repo.insertMany(userId, missing);
  return sortCatalogOptions([...existing, ...missing]);
}

export async function assertCatalogKeyAllowed(params: {
  readonly repo?: CatalogOptionSeedRepo | undefined;
  readonly userId: string;
  readonly catalogType: CatalogType;
  readonly key: string;
  readonly nowIso: string;
  readonly allowedInactiveKeys?: ReadonlySet<string> | undefined;
  readonly field?: string | undefined;
}): Promise<void> {
  const {
    repo,
    userId,
    catalogType,
    key,
    nowIso,
    allowedInactiveKeys,
    field = "type",
  } = params;

  if (repo === undefined) {
    return;
  }

  const allOptions = await ensureCatalogOptionsSeeded(repo, userId, nowIso);
  const match = allOptions.find(
    (item) => item.catalogType === catalogType && item.key === key,
  );

  if (match === undefined) {
    throw new ValidationError(
      "El tipo seleccionado no existe en el catálogo configurado.",
      { field, catalogType, value: key },
    );
  }

  if (!match.isActive && !allowedInactiveKeys?.has(key)) {
    throw new ValidationError(
      "El tipo seleccionado está oculto y no puede asignarse a nuevos registros.",
      { field, catalogType, value: key },
    );
  }
}

export function buildCatalogLabelMaps(
  options: readonly CatalogOption[],
): CatalogLabelMaps {
  const accountTypeLabels = new Map<string, string>();
  const vehicleTypeLabels = new Map<string, string>();
  const vehicleTypeShortLabels = new Map<string, string>();

  for (const option of options) {
    if (option.catalogType === "account_type") {
      accountTypeLabels.set(option.key, option.label);
    } else {
      vehicleTypeLabels.set(option.key, option.label);
      vehicleTypeShortLabels.set(option.key, option.shortLabel);
    }
  }

  return {
    accountTypeLabels,
    vehicleTypeLabels,
    vehicleTypeShortLabels,
  };
}

export async function loadCatalogLabelMaps(
  repo: Pick<CatalogOptionRepository, "findAll"> | undefined,
  userId: string,
): Promise<CatalogLabelMaps | undefined> {
  if (repo === undefined) {
    return undefined;
  }
  const options = await repo.findAll(userId);
  return options.length > 0 ? buildCatalogLabelMaps(options) : undefined;
}

export function toCatalogOptionDto(
  option: CatalogOption,
  usageCount: number,
): CatalogOptionDto {
  return {
    id: option.id,
    catalogType: option.catalogType,
    key: option.key,
    label: option.label,
    shortLabel: option.shortLabel,
    sortOrder: option.sortOrder,
    isSystem: option.isSystem,
    isActive: option.isActive,
    usageCount,
    createdAt: option.createdAt,
    updatedAt: option.updatedAt,
  };
}
