import {
  createCapitalTransaction,
  type CapitalTransaction,
} from "@/domain/entities/CapitalTransaction";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import {
  createVehicle,
  liquidateAndArchiveVehicle,
  type Vehicle,
} from "@/domain/entities/Vehicle";

export const USER_ID = "user-1";
export const ACC_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const VEH_A_ID = "11111111-1111-4111-8111-111111111111";
export const VEH_B_ID = "22222222-2222-4222-8222-222222222222";
export const VEH_C_ID = "33333333-3333-4333-8333-333333333333";

export function makeVehicle(overrides?: {
  id?: string;
  name?: string;
  initialValueCents?: number;
  startMonth?: string;
  archivedAt?: string | null;
}): Vehicle {
  const base = createVehicle({
    id: overrides?.id ?? VEH_A_ID,
    userId: USER_ID,
    name: overrides?.name ?? "Vanguard Global Stock",
    isinOrTicker: "IE00B03HCZ61",
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: overrides?.initialValueCents ?? 100_000,
    startMonth: overrides?.startMonth ?? "2026-09",
    nowIso: "2026-09-01T10:00:00.000Z",
  });
  if (overrides?.archivedAt !== undefined && overrides.archivedAt !== null) {
    return liquidateAndArchiveVehicle(base, overrides.archivedAt);
  }
  return base;
}

export function makeValuation(params: {
  id: string;
  vehicleId: string;
  yearMonth: string;
  totalValueCents: number;
  infoUnits?: string | null;
  infoUnitPriceCents?: number | null;
  nowIso?: string;
}): Valuation {
  return createValuation({
    id: params.id,
    userId: USER_ID,
    vehicleId: params.vehicleId,
    yearMonth: params.yearMonth,
    totalValueCents: params.totalValueCents,
    infoUnits: params.infoUnits ?? null,
    infoUnitPriceCents: params.infoUnitPriceCents ?? null,
    nowIso: params.nowIso ?? `${params.yearMonth}-28T18:00:00.000Z`,
  });
}

export function makeTx(params: {
  id: string;
  date: string;
  type: "buy" | "sell" | "switch" | "transfer";
  amountCents: number;
  sourceAccountId?: string | null;
  targetAccountId?: string | null;
  sourceVehicleId?: string | null;
  targetVehicleId?: string | null;
  isFullLiquidation?: boolean;
}): CapitalTransaction {
  return createCapitalTransaction({
    id: params.id,
    userId: USER_ID,
    date: params.date,
    type: params.type,
    amountCents: params.amountCents,
    sourceAccountId: params.sourceAccountId ?? null,
    targetAccountId: params.targetAccountId ?? null,
    sourceVehicleId: params.sourceVehicleId ?? null,
    targetVehicleId: params.targetVehicleId ?? null,
    isFullLiquidation: params.isFullLiquidation ?? false,
    nowIso: `${params.date}T12:00:00.000Z`,
  });
}
