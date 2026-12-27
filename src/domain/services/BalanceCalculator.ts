import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { ValidationError } from "@/domain/errors/DomainError";
import { calculateAllAccountsUpToMonthCascade } from "@/domain/services/balance-cascade.helpers";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  ChartRange,
  GetMonthlyFlowsResponseDto,
  MonthlyFlowHistoryPointDto,
  MonthlyFlowRowDto,
} from "@/shared/contracts/monthly-flows.contract";

function subtractMonthsClamped(
  end: YearMonth,
  monthsBack: number,
  floor: YearMonth,
): YearMonth {
  let current = end;
  for (let i = 0; i < monthsBack; i += 1) {
    if (!current.isAfter(floor)) {
      return floor;
    }
    current = current.previous();
  }
  return current.isBefore(floor) ? floor : current;
}

function isAccountVisibleInMonth(
  account: Account,
  targetMonth: YearMonth,
  hasActivityInTargetMonth: boolean,
): boolean {
  const startMonth = YearMonth.parse(account.startMonth);
  if (targetMonth.isBefore(startMonth)) {
    return false;
  }

  if (account.archivedAt === null) {
    return true;
  }

  const archivedMonth = YearMonth.fromIsoDate(account.archivedAt.slice(0, 10));
  if (!archivedMonth.isBefore(targetMonth)) {
    return true;
  }

  return hasActivityInTargetMonth;
}

export class BalanceCalculator {
  static calculateAccountMonth(
    account: Account,
    flows: readonly MonthlyFlow[],
    transactions: readonly CapitalTransaction[],
    targetMonth: YearMonth,
  ): MonthlyFlowRowDto {
    const startMonth = YearMonth.parse(account.startMonth);
    if (targetMonth.isBefore(startMonth)) {
      throw new ValidationError(
        "No se puede calcular el saldo para un mes anterior al mes de inicio de la cuenta.",
        {
          accountId: account.id,
          startMonth: account.startMonth,
          targetMonth: targetMonth.toString(),
        },
      );
    }

    const flowByMonth = new Map<string, MonthlyFlow>();
    for (const flow of flows) {
      if (flow.accountId === account.id) {
        flowByMonth.set(flow.yearMonth, flow);
      }
    }

    const netTxByMonth = new Map<string, Money>();
    for (const tx of transactions) {
      const affectsTarget = tx.targetAccountId === account.id;
      const affectsSource = tx.sourceAccountId === account.id;
      if (!affectsTarget && !affectsSource) {
        continue;
      }

      const amount = Money.fromCents(tx.amountCents);
      let currentNet = netTxByMonth.get(tx.yearMonth) ?? Money.zero();
      if (affectsTarget) {
        currentNet = currentNet.add(amount);
      }
      if (affectsSource) {
        currentNet = currentNet.subtract(amount);
      }
      netTxByMonth.set(tx.yearMonth, currentNet);
    }

    const months = startMonth.rangeTo(targetMonth);
    let runningBalance = Money.fromCents(account.initialBalanceCents);

    let openingBalance = runningBalance;
    let income = Money.zero();
    let expense = Money.zero();
    let netCapitalMovements = Money.zero();
    let adjustment = Money.zero();
    let closingBalance = runningBalance;
    let isClosed = false;

    for (const month of months) {
      const ymKey = month.toString();
      const flow = flowByMonth.get(ymKey);

      openingBalance = runningBalance;
      income = Money.fromCents(flow?.incomeCents ?? 0);
      expense = Money.fromCents(flow?.expenseCents ?? 0);
      adjustment = Money.fromCents(flow?.adjustmentCents ?? 0);
      netCapitalMovements = netTxByMonth.get(ymKey) ?? Money.zero();

      closingBalance = openingBalance
        .add(income)
        .subtract(expense)
        .add(netCapitalMovements)
        .add(adjustment);

      runningBalance = closingBalance;
      isClosed = flow?.isClosed ?? false;
    }

    return {
      accountId: account.id,
      accountName: account.name,
      institution: account.institution,
      accountType: account.type,
      isArchived: account.archivedAt !== null,
      yearMonth: targetMonth.toString(),
      openingBalanceCents: openingBalance.cents,
      incomeCents: income.cents,
      expenseCents: expense.cents,
      netCapitalMovementsCents: netCapitalMovements.cents,
      adjustmentCents: adjustment.cents,
      closingBalanceCents: closingBalance.cents,
      isClosed,
    };
  }

  static calculateAllAccountsForMonth(
    accounts: readonly Account[],
    flows: readonly MonthlyFlow[],
    transactions: readonly CapitalTransaction[],
    targetMonth: YearMonth,
  ): GetMonthlyFlowsResponseDto {
    const targetMonthStr = targetMonth.toString();

    const flowsByAccount = new Map<string, MonthlyFlow[]>();
    const accountsWithActivityInMonth = new Set<string>();

    for (const flow of flows) {
      const list = flowsByAccount.get(flow.accountId);
      if (list !== undefined) {
        list.push(flow);
      } else {
        flowsByAccount.set(flow.accountId, [flow]);
      }

      if (flow.yearMonth === targetMonthStr) {
        accountsWithActivityInMonth.add(flow.accountId);
      }
    }

    const txsByAccount = new Map<string, CapitalTransaction[]>();
    for (const tx of transactions) {
      if (tx.sourceAccountId !== null) {
        const list = txsByAccount.get(tx.sourceAccountId);
        if (list !== undefined) {
          list.push(tx);
        } else {
          txsByAccount.set(tx.sourceAccountId, [tx]);
        }
        if (tx.yearMonth === targetMonthStr) {
          accountsWithActivityInMonth.add(tx.sourceAccountId);
        }
      }

      if (tx.targetAccountId !== null) {
        const list = txsByAccount.get(tx.targetAccountId);
        if (list !== undefined) {
          list.push(tx);
        } else {
          txsByAccount.set(tx.targetAccountId, [tx]);
        }
        if (tx.yearMonth === targetMonthStr) {
          accountsWithActivityInMonth.add(tx.targetAccountId);
        }
      }
    }

    const rows: MonthlyFlowRowDto[] = [];
    let totalOpening = Money.zero();
    let totalIncome = Money.zero();
    let totalExpense = Money.zero();
    let totalNetCapital = Money.zero();
    let totalAdjustment = Money.zero();
    let totalClosing = Money.zero();

    for (const account of accounts) {
      const hasActivity = accountsWithActivityInMonth.has(account.id);
      if (!isAccountVisibleInMonth(account, targetMonth, hasActivity)) {
        continue;
      }

      const row = BalanceCalculator.calculateAccountMonth(
        account,
        flowsByAccount.get(account.id) ?? [],
        txsByAccount.get(account.id) ?? [],
        targetMonth,
      );

      rows.push(row);
      totalOpening = totalOpening.add(Money.fromCents(row.openingBalanceCents));
      totalIncome = totalIncome.add(Money.fromCents(row.incomeCents));
      totalExpense = totalExpense.add(Money.fromCents(row.expenseCents));
      totalNetCapital = totalNetCapital.add(
        Money.fromCents(row.netCapitalMovementsCents),
      );
      totalAdjustment = totalAdjustment.add(
        Money.fromCents(row.adjustmentCents),
      );
      totalClosing = totalClosing.add(Money.fromCents(row.closingBalanceCents));
    }

    const netSavings = totalIncome.subtract(totalExpense);
    const savingsRateRatio = netSavings.ratioTo(totalIncome);
    const isMonthClosed =
      rows.length > 0 && rows.every((row) => row.isClosed);

    return {
      yearMonth: targetMonthStr,
      rows,
      totals: {
        openingBalanceCents: totalOpening.cents,
        incomeCents: totalIncome.cents,
        expenseCents: totalExpense.cents,
        netCapitalMovementsCents: totalNetCapital.cents,
        adjustmentCents: totalAdjustment.cents,
        closingBalanceCents: totalClosing.cents,
        netSavingsCents: netSavings.cents,
        savingsRateRatio,
      },
      isMonthClosed,
    };
  }

  static calculateAllAccountsUpToMonth(
    accounts: readonly Account[],
    flows: readonly MonthlyFlow[],
    transactions: readonly CapitalTransaction[],
    upToMonth: YearMonth,
  ): Map<string, GetMonthlyFlowsResponseDto> {
    return calculateAllAccountsUpToMonthCascade(
      accounts,
      flows,
      transactions,
      upToMonth,
    );
  }

  static calculateMonthlyHistory(
    flows: readonly MonthlyFlow[],
    range: ChartRange,
    asOfMonth: YearMonth,
  ): MonthlyFlowHistoryPointDto[] {
    if (flows.length === 0) {
      return [];
    }

    const flowsByMonth = new Map<string, MonthlyFlow[]>();
    let firstDataMonth: YearMonth | null = null;

    for (const flow of flows) {
      const ym = YearMonth.parse(flow.yearMonth);
      if (firstDataMonth === null || ym.isBefore(firstDataMonth)) {
        firstDataMonth = ym;
      }

      const existing = flowsByMonth.get(flow.yearMonth);
      if (existing !== undefined) {
        existing.push(flow);
      } else {
        flowsByMonth.set(flow.yearMonth, [flow]);
      }
    }

    if (firstDataMonth === null || asOfMonth.isBefore(firstDataMonth)) {
      return [];
    }

    let windowStart: YearMonth;
    switch (range) {
      case "6m":
        windowStart = subtractMonthsClamped(asOfMonth, 5, firstDataMonth);
        break;
      case "1y":
        windowStart = subtractMonthsClamped(asOfMonth, 11, firstDataMonth);
        break;
      case "all":
        windowStart = firstDataMonth;
        break;
    }

    const months = windowStart.rangeTo(asOfMonth);
    return months.map((month) => {
      const ymStr = month.toString();
      const monthFlows = flowsByMonth.get(ymStr) ?? [];

      let income = Money.zero();
      let expense = Money.zero();
      for (const flow of monthFlows) {
        income = income.add(Money.fromCents(flow.incomeCents));
        expense = expense.add(Money.fromCents(flow.expenseCents));
      }

      const netSavings = income.subtract(expense);
      const savingsRateRatio = netSavings.ratioTo(income);
      const isClosed =
        monthFlows.length > 0 && monthFlows.every((flow) => flow.isClosed);

      return {
        yearMonth: ymStr,
        incomeCents: income.cents,
        expenseCents: expense.cents,
        netSavingsCents: netSavings.cents,
        savingsRateRatio,
        isClosed,
      };
    });
  }
}
