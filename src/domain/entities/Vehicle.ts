import {
  normalizeOptionalBucketKey,
  normalizeOptionalKidRiskLevel,
} from "@/domain/entities/BucketTarget";
import {
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import {
  VehicleTypeSchema,
  type PatrimonialBucket,
  type VehicleType,
} from "@/shared/contracts/enums.contract";

const MAX_VEHICLE_NAME_LENGTH = 100;
const MAX_VEHICLE_INSTITUTION_LENGTH = 80;
const MAX_ISIN_OR_TICKER_LENGTH = 24;
const MAX_YAHOO_TICKER_LENGTH = 24;
const INFO_UNITS_REGEX = /^\d+(\.\d{1,8})?$/;

export interface Vehicle {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isinOrTicker: string | null;
  readonly yahooTicker: string | null;
  readonly type: VehicleType;
  readonly institution: string;
  readonly initialValueCents: number;
  readonly startMonth: string;
  readonly infoUnits: string | null;
  readonly infoUnitPriceCents: number | null;
  readonly infoUpdatedAt: string | null;
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: number | null;
  readonly archivedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateVehicleParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isinOrTicker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly type: VehicleType;
  readonly institution: string;
  readonly initialValueCents: number;
  readonly startMonth: string;
  readonly infoUnits?: string | null | undefined;
  readonly infoUnitPriceCents?: number | null | undefined;
  readonly bucketKey?: PatrimonialBucket | null | undefined;
  readonly kidRiskLevel?: number | null | undefined;
  readonly nowIso: string;
}

export interface UpdateVehicleChanges {
  readonly name?: string | undefined;
  readonly isinOrTicker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly type?: VehicleType | undefined;
  readonly institution?: string | undefined;
  readonly initialValueCents?: number | undefined;
  readonly startMonth?: string | undefined;
  readonly infoUnits?: string | null | undefined;
  readonly infoUnitPriceCents?: number | null | undefined;
  readonly bucketKey?: PatrimonialBucket | null | undefined;
  readonly kidRiskLevel?: number | null | undefined;
}

function normalizeRequiredText(
  raw: string,
  field: "name" | "institution",
  maxLength: number,
  emptyMessage: string,
): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(emptyMessage, { field });
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`Máximo ${maxLength} caracteres.`, {
      field,
      maxLength,
    });
  }
  return trimmed;
}

function normalizeIsinOrTicker(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_ISIN_OR_TICKER_LENGTH) {
    throw new ValidationError(
      `Máximo ${MAX_ISIN_OR_TICKER_LENGTH} caracteres.`,
      { field: "isinOrTicker", maxLength: MAX_ISIN_OR_TICKER_LENGTH },
    );
  }
  return trimmed.toUpperCase();
}

function normalizeYahooTicker(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_YAHOO_TICKER_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_YAHOO_TICKER_LENGTH} caracteres.`, {
      field: "yahooTicker",
      maxLength: MAX_YAHOO_TICKER_LENGTH,
    });
  }
  const normalized = trimmed.toUpperCase();
  if (!YAHOO_TICKER_REGEX.test(normalized)) {
    throw new ValidationError(
      "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F).",
      { field: "yahooTicker", value: raw },
    );
  }
  return normalized;
}

function validateVehicleType(type: VehicleType): VehicleType {
  const parsed = VehicleTypeSchema.safeParse(type);
  if (!parsed.success) {
    throw new ValidationError("Tipo de vehículo no válido.", {
      field: "type",
      value: type,
    });
  }
  return parsed.data;
}

function parseNonNegativeMoney(
  cents: number,
  field: "initialValueCents" | "infoUnitPriceCents",
): Money {
  const money = Money.fromCents(cents);
  if (money.isNegative()) {
    throw new ValidationError("El importe no puede ser negativo.", {
      field,
      cents,
    });
  }
  return money;
}

function normalizeInfoUnits(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (!INFO_UNITS_REGEX.test(trimmed)) {
    throw new ValidationError("Formato decimal inválido (ej. 12.3456).", {
      field: "infoUnits",
    });
  }
  return trimmed;
}

function normalizeInfoUnitPriceCents(
  cents: number | null | undefined,
): number | null {
  if (cents === undefined || cents === null) {
    return null;
  }
  return parseNonNegativeMoney(cents, "infoUnitPriceCents").cents;
}

export function createVehicle(params: CreateVehicleParams): Vehicle {
  const name = normalizeRequiredText(
    params.name,
    "name",
    MAX_VEHICLE_NAME_LENGTH,
    "El nombre es obligatorio.",
  );
  const isinOrTicker = normalizeIsinOrTicker(params.isinOrTicker);
  const yahooTicker = normalizeYahooTicker(params.yahooTicker);
  const type = validateVehicleType(params.type);
  const institution = normalizeRequiredText(
    params.institution,
    "institution",
    MAX_VEHICLE_INSTITUTION_LENGTH,
    "La entidad es obligatoria.",
  );
  const initialValue = parseNonNegativeMoney(
    params.initialValueCents,
    "initialValueCents",
  );
  const startMonth = YearMonth.parse(params.startMonth);
  const infoUnits = normalizeInfoUnits(params.infoUnits);
  const infoUnitPriceCents = normalizeInfoUnitPriceCents(
    params.infoUnitPriceCents,
  );
  const bucketKey = normalizeOptionalBucketKey(params.bucketKey);
  const kidRiskLevel = normalizeOptionalKidRiskLevel(params.kidRiskLevel);
  const hasInfo = infoUnits !== null || infoUnitPriceCents !== null;

  return {
    id: params.id,
    userId: params.userId,
    name,
    isinOrTicker,
    yahooTicker,
    type,
    institution,
    initialValueCents: initialValue.cents,
    startMonth: startMonth.toString(),
    infoUnits,
    infoUnitPriceCents,
    infoUpdatedAt: hasInfo ? params.nowIso : null,
    bucketKey,
    kidRiskLevel,
    archivedAt: null,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

function hasAnyVehicleChange(changes: UpdateVehicleChanges): boolean {
  return Object.values(changes).some((value) => value !== undefined);
}

function resolveUpdatedVehicleIdentity(
  vehicle: Vehicle,
  changes: UpdateVehicleChanges,
): Pick<
  Vehicle,
  "name" | "isinOrTicker" | "yahooTicker" | "type" | "institution"
> {
  return {
    name:
      changes.name !== undefined
        ? normalizeRequiredText(
            changes.name,
            "name",
            MAX_VEHICLE_NAME_LENGTH,
            "El nombre es obligatorio.",
          )
        : vehicle.name,
    isinOrTicker:
      changes.isinOrTicker !== undefined
        ? normalizeIsinOrTicker(changes.isinOrTicker)
        : vehicle.isinOrTicker,
    yahooTicker:
      changes.yahooTicker !== undefined
        ? normalizeYahooTicker(changes.yahooTicker)
        : vehicle.yahooTicker,
    type:
      changes.type !== undefined
        ? validateVehicleType(changes.type)
        : vehicle.type,
    institution:
      changes.institution !== undefined
        ? normalizeRequiredText(
            changes.institution,
            "institution",
            MAX_VEHICLE_INSTITUTION_LENGTH,
            "La entidad es obligatoria.",
          )
        : vehicle.institution,
  };
}

function resolveUpdatedVehicleMetrics(
  vehicle: Vehicle,
  changes: UpdateVehicleChanges,
  nowIso: string,
): Pick<
  Vehicle,
  | "initialValueCents"
  | "startMonth"
  | "infoUnits"
  | "infoUnitPriceCents"
  | "infoUpdatedAt"
  | "bucketKey"
  | "kidRiskLevel"
> {
  const infoUnits =
    changes.infoUnits !== undefined
      ? normalizeInfoUnits(changes.infoUnits)
      : vehicle.infoUnits;
  const infoUnitPriceCents =
    changes.infoUnitPriceCents !== undefined
      ? normalizeInfoUnitPriceCents(changes.infoUnitPriceCents)
      : vehicle.infoUnitPriceCents;

  const infoTouched =
    changes.infoUnits !== undefined || changes.infoUnitPriceCents !== undefined;
  const infoUpdatedAt = infoTouched
    ? infoUnits === null && infoUnitPriceCents === null
      ? null
      : nowIso
    : vehicle.infoUpdatedAt;

  return {
    initialValueCents:
      changes.initialValueCents !== undefined
        ? parseNonNegativeMoney(changes.initialValueCents, "initialValueCents")
            .cents
        : vehicle.initialValueCents,
    startMonth:
      changes.startMonth !== undefined
        ? YearMonth.parse(changes.startMonth).toString()
        : vehicle.startMonth,
    infoUnits,
    infoUnitPriceCents,
    infoUpdatedAt,
    bucketKey:
      changes.bucketKey !== undefined
        ? normalizeOptionalBucketKey(changes.bucketKey)
        : vehicle.bucketKey,
    kidRiskLevel:
      changes.kidRiskLevel !== undefined
        ? normalizeOptionalKidRiskLevel(changes.kidRiskLevel)
        : vehicle.kidRiskLevel,
  };
}

export function updateVehicle(
  vehicle: Vehicle,
  changes: UpdateVehicleChanges,
  nowIso: string,
): Vehicle {
  if (!hasAnyVehicleChange(changes)) {
    throw new ValidationError(
      "Debe proporcionar al menos un campo para actualizar.",
    );
  }

  return {
    ...vehicle,
    ...resolveUpdatedVehicleIdentity(vehicle, changes),
    ...resolveUpdatedVehicleMetrics(vehicle, changes, nowIso),
    updatedAt: nowIso,
  };
}

export function archiveVehicle(
  vehicle: Vehicle,
  currentValue: Money,
  nowIso: string,
): Vehicle {
  if (!currentValue.isZero()) {
    throw new ZeroBalanceRequiredError(
      "No se puede archivar el vehículo porque su valor actual debe ser 0,00 €.",
      { currentValueCents: currentValue.cents },
    );
  }

  if (vehicle.archivedAt !== null) {
    return vehicle;
  }

  return {
    ...vehicle,
    archivedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function liquidateAndArchiveVehicle(
  vehicle: Vehicle,
  nowIso: string,
): Vehicle {
  return {
    ...vehicle,
    archivedAt: nowIso,
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    updatedAt: nowIso,
  };
}

export function unarchiveVehicle(vehicle: Vehicle, nowIso: string): Vehicle {
  if (vehicle.archivedAt === null) {
    return vehicle;
  }

  return {
    ...vehicle,
    archivedAt: null,
    updatedAt: nowIso,
  };
}
