import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { computeGainLossRatio } from "@/domain/services/portfolio/portfolio-helpers";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { GetMonthlyFlowsResponseDto } from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type {
  ExecutiveAccountRowDto,
  ExecutiveAccountsSectionDto,
  ExecutiveVehiclesSectionDto,
  LiquidatedVehicleNoteDto,
} from "@/shared/contracts/reports.contract";

function accumulateAccountPeriodFlows(
  flows: readonly MonthlyFlow[],
  fromMonthStr: string,
  toMonthStr: string,
): {
  readonly incomeByAccount: Map<string, Money>;
  readonly expenseByAccount: Map<string, Money>;
} {
  const incomeByAccount = new Map<string, Money>();
  const expenseByAccount = new Map<string, Money>();

  for (const flow of flows) {
    if (flow.yearMonth < fromMonthStr || flow.yearMonth > toMonthStr) {
      continue;
    }
    const prevIncome = incomeByAccount.get(flow.accountId) ?? Money.zero();
    incomeByAccount.set(
      flow.accountId,
      prevIncome.add(Money.fromCents(flow.incomeCents)),
    );

    const prevExpense = expenseByAccount.get(flow.accountId) ?? Money.zero();
    expenseByAccount.set(
      flow.accountId,
      prevExpense.add(Money.fromCents(flow.expenseCents)),
    );
  }

  return { incomeByAccount, expenseByAccount };
}

function countAccountsArchivedInPeriod(
  accounts: readonly Account[],
  fromMonthStr: string,
  toMonthStr: string,
): number {
  let count = 0;

  for (const account of accounts) {
    if (account.archivedAt === null) {
      continue;
    }
    const archivedMonthStr = YearMonth.fromIsoDate(
      account.archivedAt.slice(0, 10),
    ).toString();
    if (archivedMonthStr >= fromMonthStr && archivedMonthStr <= toMonthStr) {
      count += 1;
    }
  }

  return count;
}

function sortExecutiveAccountRows(
  rows: readonly ExecutiveAccountRowDto[],
): ExecutiveAccountRowDto[] {
  return [...rows].sort((a, b) => {
    const aArchived = a.isArchived ? 1 : 0;
    const bArchived = b.isArchived ? 1 : 0;
    if (aArchived !== bArchived) {
      return aArchived - bArchived;
    }
    if (a.closingBalanceCents !== b.closingBalanceCents) {
      return b.closingBalanceCents - a.closingBalanceCents;
    }
    const nameCmp = a.name.localeCompare(b.name, "es-ES");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.accountId.localeCompare(b.accountId);
  });
}

export function buildExecutiveAccountsSection(params: {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly toBalances: GetMonthlyFlowsResponseDto;
  readonly fromMonthStr: string;
  readonly toMonthStr: string;
}): ExecutiveAccountsSectionDto {
  const { accounts, flows, toBalances, fromMonthStr, toMonthStr } = params;
  const { incomeByAccount, expenseByAccount } = accumulateAccountPeriodFlows(
    flows,
    fromMonthStr,
    toMonthStr,
  );

  const visibleRows = sortExecutiveAccountRows(
    toBalances.rows
      .filter((row) => !row.isArchived || row.closingBalanceCents !== 0)
      .map((row) => ({
        accountId: row.accountId,
        name: row.accountName,
        institution: row.institution,
        type: row.accountType,
        isArchived: row.isArchived,
        periodIncomeCents: (
          incomeByAccount.get(row.accountId) ?? Money.zero()
        ).cents,
        periodExpenseCents: (
          expenseByAccount.get(row.accountId) ?? Money.zero()
        ).cents,
        closingBalanceCents: row.closingBalanceCents,
        isClosedAtEnd: row.isClosed,
      })),
  );

  let totalIncome = Money.zero();
  let totalExpense = Money.zero();
  let totalClosing = Money.zero();
  for (const row of visibleRows) {
    totalIncome = totalIncome.add(Money.fromCents(row.periodIncomeCents));
    totalExpense = totalExpense.add(Money.fromCents(row.periodExpenseCents));
    totalClosing = totalClosing.add(Money.fromCents(row.closingBalanceCents));
  }

  return {
    rows: visibleRows,
    totals: {
      periodIncomeCents: totalIncome.cents,
      periodExpenseCents: totalExpense.cents,
      closingBalanceCents: totalClosing.cents,
    },
    archivedInPeriodCount: countAccountsArchivedInPeriod(
      accounts,
      fromMonthStr,
      toMonthStr,
    ),
  };
}

function buildLiquidatedVehiclesInPeriod(params: {
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly transactions: readonly CapitalTransaction[];
  readonly fromMonthStr: string;
  readonly toMonthStr: string;
}): LiquidatedVehicleNoteDto[] {
  const {
    vehicles,
    valuationsByVehicle,
    transactions,
    fromMonthStr,
    toMonthStr,
  } = params;

  const vehicleById = new Map<string, Vehicle>(
    vehicles.map((vehicle) => [vehicle.id, vehicle]),
  );

  const liquidationTxs = transactions
    .filter(
      (tx) =>
        tx.type === "sell" &&
        tx.isFullLiquidation &&
        tx.sourceVehicleId !== null &&
        tx.yearMonth >= fromMonthStr &&
        tx.yearMonth <= toMonthStr,
    )
    .sort((a, b) => {
      const ymCmp = a.yearMonth.localeCompare(b.yearMonth);
      if (ymCmp !== 0) {
        return ymCmp;
      }
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      return a.id.localeCompare(b.id);
    });

  const notes: LiquidatedVehicleNoteDto[] = [];
  for (const tx of liquidationTxs) {
    if (tx.sourceVehicleId === null) {
      continue;
    }
    const vehicle = vehicleById.get(tx.sourceVehicleId);
    if (vehicle === undefined) {
      continue;
    }

    const liquidationPosition = PortfolioCalculator.calculateVehiclePosition({
      vehicle,
      valuations: valuationsByVehicle.get(vehicle.id) ?? [],
      transactions,
      asOfMonth: YearMonth.parse(tx.yearMonth),
      totalPortfolioValueCents: null,
    });

    notes.push({
      vehicleId: vehicle.id,
      name: vehicle.name,
      liquidationMonth: tx.yearMonth,
      totalReimbursedCents: tx.amountCents,
      registeredNetResultCents: liquidationPosition.gainLossCents,
    });
  }

  return notes;
}

export function buildExecutiveVehiclesSection(params: {
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly transactions: readonly CapitalTransaction[];
  readonly allPositions: readonly PortfolioPositionDto[];
  readonly fromMonthStr: string;
  readonly toMonthStr: string;
}): ExecutiveVehiclesSectionDto {
  const {
    vehicles,
    valuationsByVehicle,
    transactions,
    allPositions,
    fromMonthStr,
    toMonthStr,
  } = params;

  const visiblePositions = allPositions.filter(
    (pos) =>
      pos.vehicle.startMonth <= toMonthStr &&
      (pos.vehicle.archivedAt === null || pos.currentValueCents !== 0),
  );

  let totalNetContributed = Money.zero();
  let totalCurrentValue = Money.zero();
  for (const pos of visiblePositions) {
    totalNetContributed = totalNetContributed.add(
      Money.fromCents(pos.netContributedCents),
    );
    totalCurrentValue = totalCurrentValue.add(
      Money.fromCents(pos.currentValueCents),
    );
  }
  const totalGainLoss = totalCurrentValue.subtract(totalNetContributed);

  return {
    positions: visiblePositions,
    totals: {
      netContributedCents: totalNetContributed.cents,
      currentValueCents: totalCurrentValue.cents,
      gainLossCents: totalGainLoss.cents,
      gainLossRatio: computeGainLossRatio(totalGainLoss, totalNetContributed),
    },
    liquidatedInPeriod: buildLiquidatedVehiclesInPeriod({
      vehicles,
      valuationsByVehicle,
      transactions,
      fromMonthStr,
      toMonthStr,
    }),
  };
}
