import { normalizeCatalogLabel } from "@/domain/entities/CatalogOption";
import {
  ALL_DEFAULT_CATALOG_OPTION_SEEDS,
  DEFAULT_ACCOUNT_TYPE_SEEDS,
  DEFAULT_VEHICLE_TYPE_SEEDS,
} from "@/domain/services/CatalogOptionSeed";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";
import type { BackupCatalogOptionDto } from "@/shared/contracts/backup-v8.contract";
import {
  CatalogKeySchema,
  MAX_CATALOG_OPTIONS_PER_TYPE,
  type CatalogType,
} from "@/shared/contracts/catalog-options.contract";
import { validateNonBlankText } from "./field-validators";

export interface AllowedCatalogTypeSets {
  readonly accountTypes: ReadonlySet<string>;
  readonly vehicleTypes: ReadonlySet<string>;
}

const DEFAULT_ALLOWED_SETS: AllowedCatalogTypeSets = {
  accountTypes: new Set(DEFAULT_ACCOUNT_TYPE_SEEDS.map((s) => s.key)),
  vehicleTypes: new Set(DEFAULT_VEHICLE_TYPE_SEEDS.map((s) => s.key)),
};

interface CatalogValidationState {
  readonly ids: Set<string>;
  readonly keysByType: Record<CatalogType, Set<string>>;
  readonly labelsByType: Record<CatalogType, Set<string>>;
  readonly countsByType: Record<CatalogType, number>;
  readonly activeCountsByType: Record<CatalogType, number>;
}

function validateCatalogOptionEntry(
  errors: string[],
  option: BackupCatalogOptionDto,
  state: CatalogValidationState,
): void {
  if (state.ids.has(option.id)) {
    errors.push(`Opción de catálogo duplicada con id "${option.id}".`);
  } else {
    state.ids.add(option.id);
  }

  const parsedKey = CatalogKeySchema.safeParse(option.key);
  if (!parsedKey.success) {
    errors.push(
      `Opción de catálogo "${option.id}" (key): clave "${option.key}" no válida.`,
    );
  }

  validateNonBlankText(
    errors,
    `Opción de catálogo "${option.id}" (label)`,
    option.label,
  );
  validateNonBlankText(
    errors,
    `Opción de catálogo "${option.id}" (shortLabel)`,
    option.shortLabel,
  );

  const keys = state.keysByType[option.catalogType];
  if (keys.has(option.key)) {
    errors.push(
      `Opción de catálogo "${option.id}" (${option.catalogType}): clave duplicada "${option.key}".`,
    );
  } else {
    keys.add(option.key);
  }

  const normalizedLabel = normalizeCatalogLabel(option.label);
  const labels = state.labelsByType[option.catalogType];
  if (normalizedLabel.length > 0 && labels.has(normalizedLabel)) {
    errors.push(
      `Opción de catálogo "${option.id}" (${option.catalogType}): etiqueta duplicada "${option.label}".`,
    );
  } else if (normalizedLabel.length > 0) {
    labels.add(normalizedLabel);
  }

  state.countsByType[option.catalogType] += 1;
  if (option.isActive) {
    state.activeCountsByType[option.catalogType] += 1;
  }
}

export function validateCatalogOptionsSection(
  errors: string[],
  options: readonly BackupCatalogOptionDto[],
): AllowedCatalogTypeSets {
  if (!Array.isArray(options)) {
    errors.push("catalogOptions debe ser un array válido.");
    return {
      accountTypes: new Set<string>(),
      vehicleTypes: new Set<string>(),
    };
  }

  const state: CatalogValidationState = {
    ids: new Set<string>(),
    keysByType: {
      account_type: new Set<string>(),
      vehicle_type: new Set<string>(),
    },
    labelsByType: {
      account_type: new Set<string>(),
      vehicle_type: new Set<string>(),
    },
    countsByType: { account_type: 0, vehicle_type: 0 },
    activeCountsByType: { account_type: 0, vehicle_type: 0 },
  };

  for (const option of options) {
    validateCatalogOptionEntry(errors, option, state);
  }

  for (const catalogType of ["account_type", "vehicle_type"] as const) {
    if (state.countsByType[catalogType] > MAX_CATALOG_OPTIONS_PER_TYPE) {
      errors.push(
        `Catálogo "${catalogType}": supera el máximo permitido de ${MAX_CATALOG_OPTIONS_PER_TYPE} opciones.`,
      );
    }
    if (state.activeCountsByType[catalogType] < 1) {
      errors.push(
        `Catálogo "${catalogType}": debe existir al menos una opción activa.`,
      );
    }
  }

  for (const spec of ALL_DEFAULT_CATALOG_OPTION_SEEDS) {
    if (!state.keysByType[spec.catalogType].has(spec.key)) {
      errors.push(
        `Catálogo "${spec.catalogType}": falta la opción base del sistema "${spec.key}".`,
      );
    }
  }

  return {
    accountTypes: state.keysByType.account_type,
    vehicleTypes: state.keysByType.vehicle_type,
  };
}

export function resolveAllowedCatalogTypes(
  errors: string[],
  backup: BackupFileDto,
): AllowedCatalogTypeSets {
  if (
    backup.schemaVersion === 8 ||
    backup.schemaVersion === 9 ||
    backup.schemaVersion === 10 ||
    backup.schemaVersion === 11
  ) {
    return validateCatalogOptionsSection(errors, backup.data.catalogOptions);
  }
  return DEFAULT_ALLOWED_SETS;
}

export function validateCatalogTypeReferences(
  errors: string[],
  backup: BackupFileDto,
  allowed: AllowedCatalogTypeSets,
): void {
  for (const account of backup.data.accounts) {
    if (!allowed.accountTypes.has(account.type)) {
      errors.push(
        `Cuenta "${account.id}": tipo de cuenta no reconocido ("${account.type}").`,
      );
    }
  }

  for (const vehicle of backup.data.vehicles) {
    if (!allowed.vehicleTypes.has(vehicle.type)) {
      errors.push(
        `Vehículo "${vehicle.id}": tipo de vehículo no reconocido ("${vehicle.type}").`,
      );
    }
  }

  for (const goal of backup.data.goals) {
    if (goal.scope !== "vehicle_types") {
      continue;
    }
    for (const typeKey of goal.scopeIds) {
      if (!allowed.vehicleTypes.has(typeKey)) {
        errors.push(
          `Objetivo "${goal.id}": tipo de vehículo no reconocido en scopeIds ("${typeKey}").`,
        );
      }
    }
  }

  if (backup.schemaVersion !== 1) {
    for (const instrument of backup.data.analysisInstruments) {
      if (
        instrument.type !== "index" &&
        !allowed.vehicleTypes.has(instrument.type)
      ) {
        errors.push(
          `Instrumento "${instrument.id}": tipo de vehículo no reconocido ("${instrument.type}").`,
        );
      }
    }
  }

  if (backup.schemaVersion !== 1 && backup.schemaVersion !== 2) {
    for (const instrument of backup.data.watchlistInstruments) {
      if (
        instrument.type !== "index" &&
        !allowed.vehicleTypes.has(instrument.type)
      ) {
        errors.push(
          `Watchlist "${instrument.id}": tipo de vehículo no reconocido ("${instrument.type}").`,
        );
      }
    }
  }
}
