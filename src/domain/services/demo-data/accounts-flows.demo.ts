import { createAccount, type Account } from "@/domain/entities/Account";
import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import type { DemoBuildContext } from "./deterministic-ids";

export interface DemoAccountRefs {
  readonly checking: Account;
  readonly savings: Account;
  readonly brokerCash: Account;
}

export interface DemoAccountsAndFlowsResult {
  readonly accounts: readonly Account[];
  readonly accountRefs: DemoAccountRefs;
  readonly monthlyFlows: readonly MonthlyFlow[];
}

const CHECKING_INCOMES = [
  320_000, 320_000, 325_000, 325_000, 330_000, 330_000,
] as const;

const CHECKING_EXPENSES = [
  185_000, 192_000, 178_000, 189_000, 184_000, 175_000,
] as const;

const SAVINGS_INTERESTS = [2_500, 2_600, 2_750, 2_900, 3_050, 3_200] as const;

function buildDemoAccounts(ctx: DemoBuildContext): DemoAccountRefs {
  const { userId, startMonth, nowIso, id } = ctx;

  const checking = createAccount({
    id: id("account:checking"),
    userId,
    name: "Cuenta Nómina",
    institution: "BBVA",
    type: "checking",
    initialBalanceCents: 450_000,
    startMonth,
    bucketKey: "safety_liquidity",
    kidRiskLevel: 0,
    nowIso,
  });

  const savings = createAccount({
    id: id("account:savings"),
    userId,
    name: "Cuenta Remunerada",
    institution: "MyInvestor",
    type: "savings",
    initialBalanceCents: 1_200_000,
    startMonth,
    bucketKey: "defensive_income",
    kidRiskLevel: 1,
    nowIso,
  });

  const brokerCash = createAccount({
    id: id("account:broker_cash"),
    userId,
    name: "Efectivo Bróker",
    institution: "MyInvestor",
    type: "broker_cash",
    initialBalanceCents: 150_000,
    startMonth,
    bucketKey: "safety_liquidity",
    kidRiskLevel: 0,
    nowIso,
  });

  return { checking, savings, brokerCash };
}

function buildDemoMonthlyFlows(
  ctx: DemoBuildContext,
  refs: DemoAccountRefs,
): readonly MonthlyFlow[] {
  const { userId, months, nowIso, id } = ctx;
  const monthlyFlows: MonthlyFlow[] = [];

  // 6 meses de flujos mensuales (m0..m4 cerrados, m5 abierto)
  for (let i = 0; i < 6; i += 1) {
    const month = months[i];
    const incomeCents = CHECKING_INCOMES[i];
    const expenseCents = CHECKING_EXPENSES[i];
    const interestCents = SAVINGS_INTERESTS[i];
    if (
      month === undefined ||
      incomeCents === undefined ||
      expenseCents === undefined ||
      interestCents === undefined
    ) {
      continue;
    }

    const yearMonth = month.toString();
    const isClosed = i < 5;

    monthlyFlows.push(
      createMonthlyFlow({
        id: id(`flow:checking:${i}`),
        userId,
        accountId: refs.checking.id,
        yearMonth,
        incomeCents,
        expenseCents,
        adjustmentCents: 0,
        isClosed,
        nowIso,
      }),
      createMonthlyFlow({
        id: id(`flow:savings:${i}`),
        userId,
        accountId: refs.savings.id,
        yearMonth,
        incomeCents: interestCents,
        expenseCents: 0,
        adjustmentCents: 0,
        isClosed,
        nowIso,
      }),
      createMonthlyFlow({
        id: id(`flow:broker_cash:${i}`),
        userId,
        accountId: refs.brokerCash.id,
        yearMonth,
        incomeCents: 0,
        expenseCents: 0,
        adjustmentCents: 0,
        isClosed,
        nowIso,
      }),
    );
  }

  return monthlyFlows;
}

export function buildDemoAccountsAndFlows(
  ctx: DemoBuildContext,
): DemoAccountsAndFlowsResult {
  const accountRefs = buildDemoAccounts(ctx);
  const accounts: readonly Account[] = [
    accountRefs.checking,
    accountRefs.savings,
    accountRefs.brokerCash,
  ];
  const monthlyFlows = buildDemoMonthlyFlows(ctx, accountRefs);

  return { accounts, accountRefs, monthlyFlows };
}
