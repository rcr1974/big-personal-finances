import type { VehicleType } from "@/shared/contracts/enums.contract";
import { InfoUnitsSchema } from "@/shared/contracts/vehicles.contract";

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  fund: "Fondo de inversión",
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
