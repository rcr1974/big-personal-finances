import type { Account } from "@/domain/entities/Account";
import { createAnnualGoal, type AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { GoalCalculationContext } from "@/domain/services/GoalCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export const USER_ID = "user-1";
export const ACC_1_ID = "11111111-1111-4111-8111-111111111111";
export const ACC_2_ID = "11111111-1111-4111-8111-111111111112";
export const ACC_LATE_ID = "11111111-1111-4111-8111-111111111113";
export const VEH_FUND_1 = "22222222-2222-4222-8222-222222222221";
export const VEH_FUND_2 = "22222222-2222-4222-8222-222222222222";
export const VEH_ETF_1 = "22222222-2222-4222-8222-222222222223";

export function makeAccount(overrides: Partial<Account> & { id: string }): Account {
  return {
    userId: USER_ID,
    name: "Cuenta Principal",
    institution: "ING",
    type: "checking",
    initialBalanceCents: 0,
    startMonth: "2026-01",
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeVehicle(overrides: Partial<Vehicle> & { id: string }): Vehicle {
  return {
    userId: USER_ID,
    name: "Vanguard Global Stock",
    isinOrTicker: null,
    yahooTicker: null,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 0,
    startMonth: "2026-01",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: null,
    kidRiskLevel: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeFlow(
  overrides: Partial<MonthlyFlow> & { accountId: string; yearMonth: string },
): MonthlyFlow {
  return {
    id: `flow-${overrides.accountId}-${overrides.yearMonth}`,
    userId: USER_ID,
    incomeCents: 0,
    expenseCents: 0,
    adjustmentCents: 0,
    isClosed: true,
    updatedAt: "2026-06-30T10:00:00.000Z",
    ...overrides,
  };
}

export function makeValuation(
  overrides: Partial<Valuation> & {
    vehicleId: string;
    yearMonth: string;
    totalValueCents: number;
  },
): Valuation {
  return {
    id: `val-${overrides.vehicleId}-${overrides.yearMonth}`,
    userId: USER_ID,
    infoUnits: null,
    infoUnitPriceCents: null,
    updatedAt: "2026-06-30T10:00:00.000Z",
    ...overrides,
  };
}

export function makeTx(
  overrides: Partial<CapitalTransaction> & {
    id: string;
    yearMonth: string;
    type: CapitalTransaction["type"];
    amountCents: number;
  },
): CapitalTransaction {
  return {
    userId: USER_ID,
    date: `${overrides.yearMonth}-15`,
    sourceAccountId: null,
    targetAccountId: null,
    sourceVehicleId: null,
    targetVehicleId: null,
    isFullLiquidation: false,
    notes: null,
    createdAt: "2026-06-15T10:00:00.000Z",
    ...overrides,
  };
}

export function makeGoal(overrides: Partial<AnnualGoal> = {}): AnnualGoal {
  return createAnnualGoal({
    id: overrides.id ?? "33333333-3333-4333-8333-333333333331",
    userId: overrides.userId ?? USER_ID,
    year: overrides.year ?? 2026,
    name: overrides.name ?? "Objetivo Test",
    type: overrides.type ?? "annual_savings",
    scope: overrides.scope ?? "global",
    scopeIds: overrides.scopeIds ?? [],
    targetCents: overrides.targetCents ?? 1_200_000,
    priorAccumulatedCents: overrides.priorAccumulatedCents ?? 0,
    nowIso: overrides.createdAt ?? "2026-01-05T10:00:00.000Z",
  });
}

export function emptyContext(
  currentYearMonth = YearMonth.of(2026, 6),
): GoalCalculationContext {
  return {
    accounts: [],
    flows: [],
    vehicles: [],
    valuations: [],
    transactions: [],
    currentYearMonth,
  };
}
