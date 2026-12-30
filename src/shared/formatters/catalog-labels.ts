import type {
  CatalogOptionDto,
  CatalogType,
  ListCatalogOptionsResponseDto,
} from "@/shared/contracts/catalog-options.contract";
import {
  DEFAULT_ACCOUNT_TYPES,
  DEFAULT_VEHICLE_TYPES,
} from "@/shared/contracts/enums.contract";
import {
  resolveAccountTypeLabel,
  resolveVehicleTypeLabel,
  resolveVehicleTypeShortLabel,
} from "@/shared/formatters/labels";

export const INDEX_INSTRUMENT_OPTION = {
  value: "index",
  label: "Índice de referencia",
  shortLabel: "Índice",
  isInactive: false,
} as const;

export interface CatalogSelectOption {
  readonly value: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly isInactive: boolean;
}

export interface CatalogLabelMaps {
  readonly accountLabels: ReadonlyMap<string, string>;
  readonly accountShortLabels: ReadonlyMap<string, string>;
  readonly vehicleLabels: ReadonlyMap<string, string>;
  readonly vehicleShortLabels: ReadonlyMap<string, string>;
}

const INTEGER_FORMATTER = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
});

export function buildCatalogLabelMaps(
  data?: ListCatalogOptionsResponseDto,
): CatalogLabelMaps {
  const accountLabels = new Map<string, string>();
  const accountShortLabels = new Map<string, string>();
  const vehicleLabels = new Map<string, string>();
  const vehicleShortLabels = new Map<string, string>();

  if (data !== undefined) {
    for (const option of data.accountTypes) {
      accountLabels.set(option.key, option.label);
      accountShortLabels.set(option.key, option.shortLabel);
    }
    for (const option of data.vehicleTypes) {
      vehicleLabels.set(option.key, option.label);
      vehicleShortLabels.set(option.key, option.shortLabel);
    }
  }

  return {
    accountLabels,
    accountShortLabels,
    vehicleLabels,
    vehicleShortLabels,
  };
}

export function getAccountTypeLabel(
  key: string,
  data?: ListCatalogOptionsResponseDto,
): string {
  const found = data?.accountTypes.find((item) => item.key === key);
  if (found !== undefined) {
    return found.label;
  }
  return resolveAccountTypeLabel(key);
}

export function getAccountTypeShortLabel(
  key: string,
  data?: ListCatalogOptionsResponseDto,
): string {
  const found = data?.accountTypes.find((item) => item.key === key);
  if (found !== undefined) {
    return found.shortLabel;
  }
  return resolveAccountTypeLabel(key);
}

export function getVehicleTypeLabel(
  key: string,
  data?: ListCatalogOptionsResponseDto,
): string {
  if (key === INDEX_INSTRUMENT_OPTION.value) {
    return INDEX_INSTRUMENT_OPTION.label;
  }
  const found = data?.vehicleTypes.find((item) => item.key === key);
  if (found !== undefined) {
    return found.label;
  }
  return resolveVehicleTypeLabel(key);
}

export function getVehicleTypeShortLabel(
  key: string,
  data?: ListCatalogOptionsResponseDto,
): string {
  if (key === INDEX_INSTRUMENT_OPTION.value) {
    return INDEX_INSTRUMENT_OPTION.shortLabel;
  }
  const found = data?.vehicleTypes.find((item) => item.key === key);
  if (found !== undefined) {
    return found.shortLabel;
  }
  return resolveVehicleTypeShortLabel(key);
}

function buildDefaultFallbackOptions(
  catalogType: CatalogType,
  currentKey?: string,
): CatalogSelectOption[] {
  const defaults: CatalogSelectOption[] =
    catalogType === "account_type"
      ? DEFAULT_ACCOUNT_TYPES.map((key) => ({
          value: key,
          label: resolveAccountTypeLabel(key),
          shortLabel: resolveAccountTypeLabel(key),
          isInactive: false,
        }))
      : DEFAULT_VEHICLE_TYPES.map((key) => ({
          value: key,
          label: resolveVehicleTypeLabel(key),
          shortLabel: resolveVehicleTypeShortLabel(key),
          isInactive: false,
        }));

  if (
    currentKey !== undefined &&
    currentKey.length > 0 &&
    !defaults.some((item) => item.value === currentKey)
  ) {
    defaults.push({
      value: currentKey,
      label: `${currentKey} (Oculto)`,
      shortLabel: currentKey,
      isInactive: true,
    });
  }

  return defaults;
}

export function getSelectableCatalogOptions(
  catalogType: CatalogType,
  options: readonly CatalogOptionDto[] | undefined,
  currentKey?: string,
): readonly CatalogSelectOption[] {
  if (options === undefined) {
    return buildDefaultFallbackOptions(catalogType, currentKey);
  }

  const sorted = [...options].sort((a, b) => a.sortOrder - b.sortOrder);
  const selectable: CatalogSelectOption[] = sorted
    .filter((item) => item.isActive)
    .map((item) => ({
      value: item.key,
      label: item.label,
      shortLabel: item.shortLabel,
      isInactive: false,
    }));

  if (
    currentKey !== undefined &&
    currentKey.length > 0 &&
    !selectable.some((item) => item.value === currentKey)
  ) {
    const existing = sorted.find((item) => item.key === currentKey);
    if (existing !== undefined) {
      selectable.push({
        value: existing.key,
        label: `${existing.label} (Oculto)`,
        shortLabel: existing.shortLabel,
        isInactive: true,
      });
    } else {
      const fallbackLabel =
        catalogType === "account_type"
          ? resolveAccountTypeLabel(currentKey)
          : resolveVehicleTypeLabel(currentKey);
      selectable.push({
        value: currentKey,
        label: `${fallbackLabel} (Oculto)`,
        shortLabel: fallbackLabel,
        isInactive: true,
      });
    }
  }

  return selectable;
}

export function buildInstrumentTypeOptions(
  vehicleTypes: readonly CatalogOptionDto[] | undefined,
  currentKey?: string,
): readonly CatalogSelectOption[] {
  const vehicleOptions = getSelectableCatalogOptions(
    "vehicle_type",
    vehicleTypes,
    currentKey === INDEX_INSTRUMENT_OPTION.value ? undefined : currentKey,
  );
  return [INDEX_INSTRUMENT_OPTION, ...vehicleOptions];
}

export function formatCatalogUsageCount(usageCount: number): string {
  if (usageCount <= 0) {
    return "Sin uso";
  }
  if (usageCount === 1) {
    return "1 uso";
  }
  return `${INTEGER_FORMATTER.format(usageCount)} usos`;
}
