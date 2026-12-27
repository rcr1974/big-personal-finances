import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  GetMonthlyFlowsResponseDto,
  MonthlyFlowRowDto,
} from "@/shared/contracts/monthly-flows.contract";

interface MonthAccumulator {
  readonly rows: MonthlyFlowRowDto[];
  opening: Money;
  income: Money;
  expense: Money;
  netCapital: Money;
  adjustment: Money;
  closing: Money;
}

function createMonthAccumulator(): MonthAccumulator {
  return {
    rows: [],
    opening: Money.zero(),
    income: Money.zero(),
    expense: Money.zero(),
    netCapital: Money.zero(),
    adjustment: Money.zero(),
    closing: Money.zero(),
  };
}

export function buildEmptyMonthlyFlowsResponse(
  yearMonth: string,
): GetMonthlyFlowsResponseDto {
  return {
    yearMonth,
    rows: [],
    totals: {
      openingBalanceCents: 0,
      incomeCents: 0,
      expenseCents: 0,
      netCapitalMovementsCents: 0,
      adjustmentCents: 0,
      closingBalanceCents: 0,
      netSavingsCents: 0,
      savingsRateRatio: null,
    },
    isMonthClosed: false,
  };
}

function indexFlowsAndTransactions(
  flows: readonly MonthlyFlow[],
  transactions: readonly CapitalTransaction[],
): {
  readonly flowsByAccount: Map<string, Map<string, MonthlyFlow>>;
  readonly netTxByAccount: Map<string, Map<string, Money>>;
  readonly activityKeys: Set<string>;
} {
  const flowsByAccount = new Map<string, Map<string, MonthlyFlow>>();
  const netTxByAccount = new Map<string, Map<string, Money>>();
  const activityKeys = new Set<string>();

  for (const flow of flows) {
    let byMonth = flowsByAccount.get(flow.accountId);
    if (byMonth === undefined) {
      byMonth = new Map<string, MonthlyFlow>();
      flowsByAccount.set(flow.accountId, byMonth);
    }
    byMonth.set(flow.yearMonth, flow);
    activityKeys.add(`${flow.accountId}:${flow.yearMonth}`);
  }

  const addTxDelta = (
    accountId: string,
    yearMonth: string,
    delta: Money,
  ): void => {
    let byMonth = netTxByAccount.get(accountId);
    if (byMonth === undefined) {
      byMonth = new Map<string, Money>();
      netTxByAccount.set(accountId, byMonth);
    }
    const prev = byMonth.get(yearMonth) ?? Money.zero();
    byMonth.set(yearMonth, prev.add(delta));
    activityKeys.add(`${accountId}:${yearMonth}`);
  };

  for (const tx of transactions) {
    const amount = Money.fromCents(tx.amountCents);
    if (tx.targetAccountId !== null) {
      addTxDelta(tx.targetAccountId, tx.yearMonth, amount);
    }
    if (tx.sourceAccountId !== null) {
      addTxDelta(tx.sourceAccountId, tx.yearMonth, Money.zero().subtract(amount));
    }
  }

  return { flowsByAccount, netTxByAccount, activityKeys };
}

function accumulateAccountAcrossMonths(params: {
  readonly account: Account;
  readonly startMonth: YearMonth;
  readonly upToMonth: YearMonth;
  readonly accountFlows: ReadonlyMap<string, MonthlyFlow> | undefined;
  readonly accountNetTx: ReadonlyMap<string, Money> | undefined;
  readonly activityKeys: ReadonlySet<string>;
  readonly monthAccumulators: Map<string, MonthAccumulator>;
}): void {
  const {
    account,
    startMonth,
    upToMonth,
    accountFlows,
    accountNetTx,
    activityKeys,
    monthAccumulators,
  } = params;
  const archivedMonth =
    account.archivedAt !== null
      ? YearMonth.fromIsoDate(account.archivedAt.slice(0, 10))
      : null;

  let runningBalance = Money.fromCents(account.initialBalanceCents);
  let current = startMonth;

  while (true) {
    const ymStr = current.toString();
    const flow = accountFlows?.get(ymStr);

    const opening = runningBalance;
    const income = Money.fromCents(flow?.incomeCents ?? 0);
    const expense = Money.fromCents(flow?.expenseCents ?? 0);
    const adjustment = Money.fromCents(flow?.adjustmentCents ?? 0);
    const netCapital = accountNetTx?.get(ymStr) ?? Money.zero();
    const closing = opening
      .add(income)
      .subtract(expense)
      .add(netCapital)
      .add(adjustment);

    runningBalance = closing;

    const isVisible =
      archivedMonth === null ||
      !archivedMonth.isBefore(current) ||
      activityKeys.has(`${account.id}:${ymStr}`);

    if (isVisible) {
      let bucket = monthAccumulators.get(ymStr);
      if (bucket === undefined) {
        bucket = createMonthAccumulator();
        monthAccumulators.set(ymStr, bucket);
      }

      bucket.rows.push({
        accountId: account.id,
        accountName: account.name,
        institution: account.institution,
        accountType: account.type,
        isArchived: account.archivedAt !== null,
        yearMonth: ymStr,
        openingBalanceCents: opening.cents,
        incomeCents: income.cents,
        expenseCents: expense.cents,
        netCapitalMovementsCents: netCapital.cents,
        adjustmentCents: adjustment.cents,
        closingBalanceCents: closing.cents,
        isClosed: flow?.isClosed ?? false,
      });
      bucket.opening = bucket.opening.add(opening);
      bucket.income = bucket.income.add(income);
      bucket.expense = bucket.expense.add(expense);
      bucket.netCapital = bucket.netCapital.add(netCapital);
      bucket.adjustment = bucket.adjustment.add(adjustment);
      bucket.closing = bucket.closing.add(closing);
    }

    if (current.equals(upToMonth)) {
      break;
    }
    current = current.next();
  }
}

function finalizeMonthAccumulator(
  ymStr: string,
  bucket: MonthAccumulator | undefined,
): GetMonthlyFlowsResponseDto {
  if (bucket === undefined) {
    return buildEmptyMonthlyFlowsResponse(ymStr);
  }

  const netSavings = bucket.income.subtract(bucket.expense);
  const savingsRateRatio = netSavings.ratioTo(bucket.income);
  const isMonthClosed =
    bucket.rows.length > 0 && bucket.rows.every((row) => row.isClosed);

  return {
    yearMonth: ymStr,
    rows: bucket.rows,
    totals: {
      openingBalanceCents: bucket.opening.cents,
      incomeCents: bucket.income.cents,
      expenseCents: bucket.expense.cents,
      netCapitalMovementsCents: bucket.netCapital.cents,
      adjustmentCents: bucket.adjustment.cents,
      closingBalanceCents: bucket.closing.cents,
      netSavingsCents: netSavings.cents,
      savingsRateRatio,
    },
    isMonthClosed,
  };
}

export function calculateAllAccountsUpToMonthCascade(
  accounts: readonly Account[],
  flows: readonly MonthlyFlow[],
  transactions: readonly CapitalTransaction[],
  upToMonth: YearMonth,
): Map<string, GetMonthlyFlowsResponseDto> {
  const { flowsByAccount, netTxByAccount, activityKeys } =
    indexFlowsAndTransactions(flows, transactions);

  const monthAccumulators = new Map<string, MonthAccumulator>();
  let earliestStart: YearMonth | null = null;

  for (const account of accounts) {
    const startMonth = YearMonth.parse(account.startMonth);
    if (upToMonth.isBefore(startMonth)) {
      continue;
    }
    if (earliestStart === null || startMonth.isBefore(earliestStart)) {
      earliestStart = startMonth;
    }
    accumulateAccountAcrossMonths({
      account,
      startMonth,
      upToMonth,
      accountFlows: flowsByAccount.get(account.id),
      accountNetTx: netTxByAccount.get(account.id),
      activityKeys,
      monthAccumulators,
    });
  }

  const result = new Map<string, GetMonthlyFlowsResponseDto>();
  if (earliestStart === null) {
    return result;
  }

  let current = earliestStart;
  while (true) {
    const ymStr = current.toString();
    result.set(ymStr, finalizeMonthAccumulator(ymStr, monthAccumulators.get(ymStr)));
    if (current.equals(upToMonth)) {
      break;
    }
    current = current.next();
  }

  return result;
}
