import type { VehicleType } from "@/shared/contracts/enums.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import { InfoUnitsSchema } from "@/shared/contracts/vehicles.contract";
import { formatCentsToEur } from "@/shared/formatters";

export const VEHICLE_TYPE_LABELS: {
  readonly fund: string;
  readonly fund_portfolio: string;
  readonly etf: string;
  readonly stock: string;
  readonly pension_plan: string;
  readonly [key: string]: string | undefined;
} = {
  fund: "Fondo de inversión",
  fund_portfolio: "Cartera de fondos",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan de pensiones",
};

export const VEHICLE_TYPE_OPTIONS: readonly {
  value: VehicleType;
  label: string;
}[] = [
  { value: "fund", label: VEHICLE_TYPE_LABELS.fund },
  { value: "etf", label: VEHICLE_TYPE_LABELS.etf },
  { value: "stock", label: VEHICLE_TYPE_LABELS.stock },
  { value: "pension_plan", label: VEHICLE_TYPE_LABELS.pension_plan },
];

export const VEHICLE_TYPE_PILL_OPTIONS: readonly {
  value: VehicleType | "all";
  label: string;
}[] = [
  { value: "all", label: "Todos" },
  { value: "fund", label: "Fondos" },
  { value: "etf", label: "ETFs" },
  { value: "stock", label: "Acciones" },
  { value: "pension_plan", label: "Planes de pensiones" },
];

export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function normalizeInfoUnitsInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.replace(/,/g, ".");
}

export function computeInformativeTotalCents(
  unitsRaw: string,
  unitPriceCents: number | null,
): number | null {
  if (
    unitPriceCents === null ||
    !Number.isInteger(unitPriceCents) ||
    unitPriceCents < 0
  ) {
    return null;
  }

  const normalized = normalizeInfoUnitsInput(unitsRaw);
  if (normalized === null) {
    return null;
  }

  const parsedUnits = InfoUnitsSchema.safeParse(normalized);
  if (!parsedUnits.success) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = parsedUnits.data.split(".");
  const scale = fractionPart.length;
  const unitsScaled = BigInt(`${integerPart}${fractionPart}`);
  const divisor = 10n ** BigInt(scale);
  const product = unitsScaled * BigInt(unitPriceCents);
  const rounded =
    scale === 0 ? product : (product + divisor / 2n) / divisor;

  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }

  return Number(rounded);
}

export function formatIsoDateToEs(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getPortfolioErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function getGainTone(cents: number): "default" | "positive" | "negative" {
  if (cents > 0) {
    return "positive";
  }
  if (cents < 0) {
    return "negative";
  }
  return "default";
}

export function getGainBadgeVariant(
  cents: number,
): "neutral" | "positive" | "negative" {
  if (cents > 0) {
    return "positive";
  }
  if (cents < 0) {
    return "negative";
  }
  return "neutral";
}

export function extractAvailableInstitutions(
  positions: readonly PortfolioPositionDto[],
): string[] {
  const unique = new Set<string>();
  for (const pos of positions) {
    unique.add(pos.vehicle.institution);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b, "es-ES"));
}

export interface PortfolioPositionFilters {
  search: string;
  type?: VehicleType | undefined;
  institution?: string | undefined;
}

export function filterPortfolioPositions(
  positions: readonly PortfolioPositionDto[],
  filters: PortfolioPositionFilters,
): PortfolioPositionDto[] {
  const needle = filters.search.toLowerCase();
  return positions.filter((pos) => {
    if (filters.type !== undefined && pos.vehicle.type !== filters.type) {
      return false;
    }
    if (
      filters.institution !== undefined &&
      pos.vehicle.institution !== filters.institution
    ) {
      return false;
    }
    if (needle.length === 0) {
      return true;
    }
    const matchesName = pos.vehicle.name.toLowerCase().includes(needle);
    const matchesIsin =
      pos.vehicle.isinOrTicker?.toLowerCase().includes(needle) ?? false;
    return matchesName || matchesIsin;
  });
}

export function formatInformativePosition(
  units: string | null,
  unitPriceCents: number | null,
): string | null {
  if (units !== null && unitPriceCents !== null) {
    return `${units} uds · ${formatCentsToEur(unitPriceCents)}`;
  }
  if (units !== null) {
    return `${units} uds`;
  }
  if (unitPriceCents !== null) {
    return `${formatCentsToEur(unitPriceCents)} / ud`;
  }
  return null;
}
