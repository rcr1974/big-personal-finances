import { ValidationError } from "@/domain/errors/DomainError";
import {
  CatalogKeySchema,
  CatalogTypeSchema,
  isReservedCatalogKey,
  MAX_CATALOG_LABEL_LENGTH,
  MAX_CATALOG_SHORT_LABEL_LENGTH,
  type CatalogType,
} from "@/shared/contracts/catalog-options.contract";
import { trimCharFromEnds, trimTrailingChar } from "@/shared/formatters";

const MAX_KEY_LENGTH = 40;
const MAX_SORT_ORDER = 10_000;

export interface CatalogOption {
  readonly id: string;
  readonly userId: string;
  readonly catalogType: CatalogType;
  readonly key: string;
  readonly label: string;
  readonly normalizedLabel: string;
  readonly shortLabel: string;
  readonly sortOrder: number;
  readonly isSystem: boolean;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateCatalogOptionParams {
  readonly id: string;
  readonly userId: string;
  readonly catalogType: CatalogType;
  readonly key: string;
  readonly label: string;
  readonly shortLabel?: string | null | undefined;
  readonly sortOrder: number;
  readonly isSystem: boolean;
  readonly isActive: boolean;
  readonly nowIso: string;
}

export interface UpdateCatalogOptionChanges {
  readonly label?: string | undefined;
  readonly shortLabel?: string | null | undefined;
  readonly sortOrder?: number | undefined;
  readonly isActive?: boolean | undefined;
}

export function normalizeCatalogLabel(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildBaseSlug(label: string): string {
  const asciiRaw = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  const ascii = trimCharFromEnds(asciiRaw, "_").replace(/_+/g, "_");

  if (ascii.length === 0) {
    return "custom_tipo";
  }

  let candidate = /^[a-z]/.test(ascii) ? ascii : `custom_${ascii}`;
  if (candidate.length < 2) {
    candidate = `custom_${candidate}`;
  }
  if (isReservedCatalogKey(candidate)) {
    candidate = `custom_${candidate}`;
  }
  return trimTrailingChar(candidate.slice(0, MAX_KEY_LENGTH), "_");
}

export function generateCatalogKeySlug(
  label: string,
  existingKeys: ReadonlySet<string>,
): string {
  const base = buildBaseSlug(label);
  if (!existingKeys.has(base) && !isReservedCatalogKey(base)) {
    return base;
  }

  for (let suffix = 2; suffix < 1_000; suffix += 1) {
    const suffixText = `_${suffix}`;
    const trimmedBase = trimTrailingChar(
      base.slice(0, MAX_KEY_LENGTH - suffixText.length),
      "_",
    );
    const candidate = `${trimmedBase}${suffixText}`;
    if (!existingKeys.has(candidate) && !isReservedCatalogKey(candidate)) {
      return candidate;
    }
  }

  throw new ValidationError(
    "No se pudo generar una clave única para la opción del catálogo.",
    { field: "label" },
  );
}

function validateLabel(raw: string): {
  readonly label: string;
  readonly normalizedLabel: string;
} {
  const label = raw.trim();
  if (label.length === 0) {
    throw new ValidationError("El nombre del tipo es obligatorio.", {
      field: "label",
    });
  }
  if (label.length > MAX_CATALOG_LABEL_LENGTH) {
    throw new ValidationError(
      `El nombre no puede superar ${MAX_CATALOG_LABEL_LENGTH} caracteres.`,
      { field: "label", maxLength: MAX_CATALOG_LABEL_LENGTH },
    );
  }
  return { label, normalizedLabel: normalizeCatalogLabel(label) };
}

function deriveShortLabel(
  rawShortLabel: string | null | undefined,
  fallbackLabel: string,
): string {
  const trimmed = rawShortLabel?.trim() ?? "";
  const resolved =
    trimmed.length > 0
      ? trimmed
      : fallbackLabel.slice(0, MAX_CATALOG_SHORT_LABEL_LENGTH).trim();

  if (resolved.length === 0) {
    throw new ValidationError("La etiqueta corta no puede estar vacía.", {
      field: "shortLabel",
    });
  }
  if (resolved.length > MAX_CATALOG_SHORT_LABEL_LENGTH) {
    throw new ValidationError(
      `La etiqueta corta no puede superar ${MAX_CATALOG_SHORT_LABEL_LENGTH} caracteres.`,
      { field: "shortLabel", maxLength: MAX_CATALOG_SHORT_LABEL_LENGTH },
    );
  }
  return resolved;
}

function validateSortOrder(sortOrder: number): number {
  if (
    !Number.isSafeInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > MAX_SORT_ORDER
  ) {
    throw new ValidationError(
      `El orden debe ser un entero entre 0 y ${MAX_SORT_ORDER}.`,
      { field: "sortOrder", value: sortOrder },
    );
  }
  return sortOrder;
}

export function createCatalogOption(
  params: CreateCatalogOptionParams,
): CatalogOption {
  const parsedCatalogType = CatalogTypeSchema.safeParse(params.catalogType);
  if (!parsedCatalogType.success) {
    throw new ValidationError("Tipo de catálogo no válido.", {
      field: "catalogType",
      value: params.catalogType,
    });
  }

  const parsedKey = CatalogKeySchema.safeParse(params.key);
  if (!parsedKey.success) {
    throw new ValidationError("Clave de catálogo no válida o reservada.", {
      field: "key",
      value: params.key,
    });
  }

  const { label, normalizedLabel } = validateLabel(params.label);
  const shortLabel = deriveShortLabel(params.shortLabel, label);
  const sortOrder = validateSortOrder(params.sortOrder);

  return {
    id: params.id,
    userId: params.userId,
    catalogType: parsedCatalogType.data,
    key: parsedKey.data,
    label,
    normalizedLabel,
    shortLabel,
    sortOrder,
    isSystem: params.isSystem,
    isActive: params.isActive,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateCatalogOption(
  option: CatalogOption,
  changes: UpdateCatalogOptionChanges,
  nowIso: string,
): CatalogOption {
  const hasChange =
    changes.label !== undefined ||
    changes.shortLabel !== undefined ||
    changes.sortOrder !== undefined ||
    changes.isActive !== undefined;

  if (!hasChange) {
    throw new ValidationError(
      "Debe proporcionar al menos un campo para actualizar.",
    );
  }

  const labelInfo =
    changes.label !== undefined
      ? validateLabel(changes.label)
      : { label: option.label, normalizedLabel: option.normalizedLabel };

  let shortLabel = option.shortLabel;
  if (changes.shortLabel !== undefined) {
    shortLabel = deriveShortLabel(changes.shortLabel, labelInfo.label);
  }

  const sortOrder =
    changes.sortOrder !== undefined
      ? validateSortOrder(changes.sortOrder)
      : option.sortOrder;

  return {
    ...option,
    label: labelInfo.label,
    normalizedLabel: labelInfo.normalizedLabel,
    shortLabel,
    sortOrder,
    isActive: changes.isActive ?? option.isActive,
    updatedAt: nowIso,
  };
}

export function sortCatalogOptions(
  options: readonly CatalogOption[],
): CatalogOption[] {
  return [...options].sort((left, right) => {
    if (left.sortOrder !== right.sortOrder) {
      return left.sortOrder - right.sortOrder;
    }
    const labelCmp = left.label.localeCompare(right.label, "es-ES");
    if (labelCmp !== 0) {
      return labelCmp;
    }
    return left.key.localeCompare(right.key, "es-ES");
  });
}
