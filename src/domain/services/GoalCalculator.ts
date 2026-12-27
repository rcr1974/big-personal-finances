import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  GoalStatus,
  GoalType,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import type {
  GetAnnualGoalsResponseDto,
  GoalDto,
} from "@/shared/contracts/goals.contract";

export interface GoalTemporalContext {
  readonly monthsElapsed: number;
  readonly expectedPaceRatio: number;
  readonly cutoffMonth: YearMonth;
}

export interface GoalCalculationContext {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly currentYearMonth: YearMonth;
}

export interface GoalProgressResult {
  readonly currentCents: number;
  readonly remainingCents: number;
  readonly progressRatio: number;
  readonly expectedPaceRatio: number;
  readonly projectedYearEndCents: number | null;
  readonly status: GoalStatus;
  readonly scopeLabels: string[];
}

const VEHICLE_TYPE_LABELS: Readonly<Record<VehicleType, string>> = {
  fund: "Fondo de inversión",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan de pensiones",
};

const ON_TRACK_OR_COMPLETED_STATUSES: ReadonlySet<GoalStatus> = new Set([
  "completed",
  "ahead",
  "on_track",
]);

const GOAL_PULSE_PRIORITY: Readonly<Record<GoalStatus, number>> = {
  exceeded: 0,
  warning: 0,
  behind: 0,
  on_track: 1,
  ahead: 1,
  completed: 2,
};

function isVehicleType(value: string): value is VehicleType {
  return value in VEHICLE_TYPE_LABELS;
}

function normalizeSignedZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function computeProjectedYearEndCents(
  type: GoalType,
  currentCents: number,
  monthsElapsed: number,
): number | null {
  if (type === "net_worth_target") {
    return null;
  }
  if (monthsElapsed === 0) {
    return null;
  }
  if (monthsElapsed === 12) {
    return currentCents;
  }
  const scaled = BigInt(currentCents) * 12n;
  const divisor = BigInt(monthsElapsed);
  let rounded = scaled / divisor;
  const remainder = scaled % divisor;
  if (scaled >= 0n && remainder * 2n >= divisor) {
    rounded += 1n;
  } else if (scaled < 0n && -remainder * 2n > divisor) {
    rounded -= 1n;
  }
  return normalizeSignedZero(Number(rounded));
}

function resolveGoalStatus(
  type: GoalType,
  currentCents: number,
  targetCents: number,
  monthsElapsed: number,
): GoalStatus {
  // Comparaciones racionales exactas con BigInt para evitar deriva IEEE-754 en fronteras ±0.05 (3/60) y 0.90 (9/10):
  // progressRatio = current / target; expectedPaceRatio = monthsElapsed / 12 = (5 * monthsElapsed) / 60
  const current = BigInt(currentCents);
  const target = BigInt(targetCents);
  const scaledCurrent = 60n * current;
  const upperBand = target * BigInt(5 * monthsElapsed + 3);
  const lowerBand = target * BigInt(5 * monthsElapsed - 3);

  if (type === "spending_cap") {
    if (current > target) {
      return "exceeded";
    }
    if (10n * current >= 9n * target || scaledCurrent >= upperBand) {
      return "warning";
    }
    if (scaledCurrent <= lowerBand) {
      return "ahead";
    }
    return "on_track";
  }

  if (current >= target) {
    return "completed";
  }
  if (scaledCurrent >= upperBand) {
    return "ahead";
  }
  if (scaledCurrent >= lowerBand) {
    return "on_track";
  }
  return "behind";
}

function resolveScopeLabels(
  goal: AnnualGoal,
  context: GoalCalculationContext,
): string[] {
  switch (goal.scope) {
    case "global":
      return ["Global"];
    case "accounts": {
      const accountNameById = new Map<string, string>();
      for (const account of context.accounts) {
        accountNameById.set(account.id, account.name);
      }
      return goal.scopeIds.map(
        (id) => accountNameById.get(id) ?? "Cuenta eliminada",
      );
    }
    case "vehicles": {
      const vehicleNameById = new Map<string, string>();
      for (const vehicle of context.vehicles) {
        vehicleNameById.set(vehicle.id, vehicle.name);
      }
      return goal.scopeIds.map(
        (id) => vehicleNameById.get(id) ?? "Vehículo eliminado",
      );
    }
    case "vehicle_types":
      return goal.scopeIds.map((id) =>
        isVehicleType(id) ? VEHICLE_TYPE_LABELS[id] : id,
      );
  }
}

function resolveScopedVehicles(
  goal: AnnualGoal,
  vehicles: readonly Vehicle[],
): Vehicle[] {
  const scopeSet = new Set(goal.scopeIds);
  if (goal.scope === "vehicles") {
    return vehicles.filter((vehicle) => scopeSet.has(vehicle.id));
  }
  if (goal.scope === "vehicle_types") {
    return vehicles.filter((vehicle) => scopeSet.has(vehicle.type));
  }
  return [...vehicles];
}

function calculateAnnualSavingsCents(
  goal: AnnualGoal,
  context: GoalCalculationContext,
  cutoffMonth: YearMonth,
): number {
  const yearStartStr = YearMonth.of(goal.year, 1).toString();
  const cutoffStr = cutoffMonth.toString();
  let total = Money.fromCents(goal.priorAccumulatedCents);

  if (goal.scope === "global" || goal.scope === "accounts") {
    const accountFilter =
      goal.scope === "accounts" ? new Set(goal.scopeIds) : null;

    for (const flow of context.flows) {
      if (flow.yearMonth < yearStartStr || flow.yearMonth > cutoffStr) {
        continue;
      }
      if (accountFilter !== null && !accountFilter.has(flow.accountId)) {
        continue;
      }
      total = total
        .add(Money.fromCents(flow.incomeCents))
        .subtract(Money.fromCents(flow.expenseCents));
    }

    return total.cents;
  }

  const scopedVehicleIds = new Set(
    resolveScopedVehicles(goal, context.vehicles).map((v) => v.id),
  );

  for (const tx of context.transactions) {
    if (tx.yearMonth < yearStartStr || tx.yearMonth > cutoffStr) {
      continue;
    }
    const amount = Money.fromCents(tx.amountCents);
    if (
      (tx.type === "buy" || tx.type === "switch") &&
      tx.targetVehicleId !== null &&
      scopedVehicleIds.has(tx.targetVehicleId)
    ) {
      total = total.add(amount);
    }
    if (
      (tx.type === "sell" || tx.type === "switch") &&
      tx.sourceVehicleId !== null &&
      scopedVehicleIds.has(tx.sourceVehicleId)
    ) {
      total = total.subtract(amount);
    }
  }

  return total.cents;
}

function calculateNetWorthTargetCents(
  goal: AnnualGoal,
  context: GoalCalculationContext,
  cutoffMonth: YearMonth,
): number {
  if (goal.scope === "global") {
    const liquidityCents = BalanceCalculator.calculateAllAccountsForMonth(
      context.accounts,
      context.flows,
      context.transactions,
      cutoffMonth,
    ).totals.closingBalanceCents;
    const portfolioCents =
      PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
        context.vehicles,
        context.valuations,
        cutoffMonth,
      );
    return Money.fromCents(liquidityCents).add(Money.fromCents(portfolioCents))
      .cents;
  }

  if (goal.scope === "accounts") {
    const accountSet = new Set(goal.scopeIds);
    let total = Money.zero();

    for (const account of context.accounts) {
      if (!accountSet.has(account.id)) {
        continue;
      }
      const startMonth = YearMonth.parse(account.startMonth);
      if (cutoffMonth.isBefore(startMonth)) {
        continue;
      }
      const row = BalanceCalculator.calculateAccountMonth(
        account,
        context.flows,
        context.transactions,
        cutoffMonth,
      );
      total = total.add(Money.fromCents(row.closingBalanceCents));
    }

    return total.cents;
  }

  const scopedVehicles = resolveScopedVehicles(goal, context.vehicles);
  return PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
    scopedVehicles,
    context.valuations,
    cutoffMonth,
  );
}

function calculateSpendingCapCents(
  goal: AnnualGoal,
  context: GoalCalculationContext,
  cutoffMonth: YearMonth,
): number {
  const yearStartStr = YearMonth.of(goal.year, 1).toString();
  const cutoffStr = cutoffMonth.toString();
  const accountFilter =
    goal.scope === "accounts" ? new Set(goal.scopeIds) : null;

  let total = Money.fromCents(goal.priorAccumulatedCents);
  for (const flow of context.flows) {
    if (flow.yearMonth < yearStartStr || flow.yearMonth > cutoffStr) {
      continue;
    }
    if (accountFilter !== null && !accountFilter.has(flow.accountId)) {
      continue;
    }
    total = total.add(Money.fromCents(flow.expenseCents));
  }

  return total.cents;
}

export class GoalCalculator {
  static resolveTemporalContext(
    year: number,
    currentYearMonth: YearMonth,
  ): GoalTemporalContext {
    if (year < currentYearMonth.year) {
      return {
        monthsElapsed: 12,
        expectedPaceRatio: 1,
        cutoffMonth: YearMonth.of(year, 12),
      };
    }

    if (year > currentYearMonth.year) {
      return {
        monthsElapsed: 0,
        expectedPaceRatio: 0,
        cutoffMonth: YearMonth.of(year, 1),
      };
    }

    return {
      monthsElapsed: currentYearMonth.month,
      expectedPaceRatio: currentYearMonth.month / 12,
      cutoffMonth: currentYearMonth,
    };
  }

  static calculateGoalProgress(
    goal: AnnualGoal,
    context: GoalCalculationContext,
  ): GoalProgressResult {
    const temporal = GoalCalculator.resolveTemporalContext(
      goal.year,
      context.currentYearMonth,
    );

    let currentCents: number;
    switch (goal.type) {
      case "annual_savings":
        currentCents = calculateAnnualSavingsCents(
          goal,
          context,
          temporal.cutoffMonth,
        );
        break;
      case "net_worth_target":
        currentCents = calculateNetWorthTargetCents(
          goal,
          context,
          temporal.cutoffMonth,
        );
        break;
      case "spending_cap":
        currentCents = calculateSpendingCapCents(
          goal,
          context,
          temporal.cutoffMonth,
        );
        break;
    }

    const currentMoney = Money.fromCents(currentCents);
    const targetMoney = Money.fromCents(goal.targetCents);
    const progressRatio = currentMoney.ratioTo(targetMoney) ?? 0;
    const remainingCents = Math.max(
      0,
      targetMoney.subtract(currentMoney).cents,
    );
    const projectedYearEndCents = computeProjectedYearEndCents(
      goal.type,
      currentCents,
      temporal.monthsElapsed,
    );
    const status = resolveGoalStatus(
      goal.type,
      currentCents,
      goal.targetCents,
      temporal.monthsElapsed,
    );
    const scopeLabels = resolveScopeLabels(goal, context);

    return {
      currentCents,
      remainingCents,
      progressRatio,
      expectedPaceRatio: temporal.expectedPaceRatio,
      projectedYearEndCents,
      status,
      scopeLabels,
    };
  }

  static toGoalDto(
    goal: AnnualGoal,
    context: GoalCalculationContext,
  ): GoalDto {
    const progress = GoalCalculator.calculateGoalProgress(goal, context);

    return {
      id: goal.id,
      year: goal.year,
      name: goal.name,
      type: goal.type,
      scope: goal.scope,
      scopeIds: [...goal.scopeIds],
      scopeLabels: progress.scopeLabels,
      targetCents: goal.targetCents,
      priorAccumulatedCents: goal.priorAccumulatedCents,
      currentCents: progress.currentCents,
      remainingCents: progress.remainingCents,
      progressRatio: progress.progressRatio,
      expectedPaceRatio: progress.expectedPaceRatio,
      projectedYearEndCents: progress.projectedYearEndCents,
      status: progress.status,
      createdAt: goal.createdAt,
      updatedAt: goal.updatedAt,
    };
  }

  static evaluateAnnualGoals(
    goals: readonly AnnualGoal[],
    year: number,
    context: GoalCalculationContext,
  ): GetAnnualGoalsResponseDto {
    const temporal = GoalCalculator.resolveTemporalContext(
      year,
      context.currentYearMonth,
    );

    const sortedGoals = [...goals].sort((a, b) => {
      const createdCmp = a.createdAt.localeCompare(b.createdAt);
      if (createdCmp !== 0) {
        return createdCmp;
      }
      return a.id.localeCompare(b.id);
    });

    const goalDtos = sortedGoals.map((goal) =>
      GoalCalculator.toGoalDto(goal, context),
    );

    let onTrackOrCompletedCount = 0;
    let attentionNeededCount = 0;
    for (const dto of goalDtos) {
      if (ON_TRACK_OR_COMPLETED_STATUSES.has(dto.status)) {
        onTrackOrCompletedCount += 1;
      } else {
        attentionNeededCount += 1;
      }
    }

    return {
      year,
      monthsElapsed: temporal.monthsElapsed,
      expectedPaceRatio: temporal.expectedPaceRatio,
      goals: goalDtos,
      summary: {
        totalCount: goalDtos.length,
        onTrackOrCompletedCount,
        attentionNeededCount,
      },
    };
  }

  static prioritizeTopGoals(
    goals: readonly GoalDto[],
    limit = 4,
  ): GoalDto[] {
    if (limit <= 0 || goals.length === 0) {
      return [];
    }

    return [...goals]
      .sort((a, b) => {
        const priorityDiff =
          GOAL_PULSE_PRIORITY[a.status] - GOAL_PULSE_PRIORITY[b.status];
        if (priorityDiff !== 0) {
          return priorityDiff;
        }
        const createdCmp = a.createdAt.localeCompare(b.createdAt);
        if (createdCmp !== 0) {
          return createdCmp;
        }
        return a.id.localeCompare(b.id);
      })
      .slice(0, limit);
  }
}
