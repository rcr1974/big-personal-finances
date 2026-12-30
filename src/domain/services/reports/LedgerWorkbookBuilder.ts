import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import type { SpreadsheetWorkbook } from "@/domain/ports/SpreadsheetGenerator";
import { buildEmptyMonthlyFlowsResponse } from "@/domain/services/balance-cascade.helpers";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { DistributionCalculator } from "@/domain/services/DistributionCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  buildAccountsSheet,
  buildMonthlyFlowsSheet,
} from "./ledger-accounts-flows-sheets";
import {
  buildBucketsSheet,
  buildGoalsSheet,
} from "./ledger-planning-sheets";
import {
  buildTransactionsSheet,
  buildValuationsSheet,
  buildVehiclesSheet,
} from "./ledger-portfolio-sheets";
import { buildSummarySheet } from "./ledger-summary-sheets";

export interface BuildLedgerWorkbookInput {
  readonly asOfMonth: YearMonth;
  readonly currentMonth: YearMonth;
  readonly generatedAt: string;
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly bucketTargets: readonly BucketTarget[];
  readonly goals: readonly AnnualGoal[];
  readonly accountTypeLabels?: ReadonlyMap<string, string> | undefined;
  readonly vehicleTypeLabels?: ReadonlyMap<string, string> | undefined;
}

function buildLedgerSnapshots(input: BuildLedgerWorkbookInput) {
  const {
    asOfMonth,
    accounts,
    flows,
    vehicles,
    valuations,
    transactions,
    bucketTargets,
  } = input;
  const asOfMonthStr = asOfMonth.toString();
  const flowsUpToAsOf = flows.filter((f) => f.yearMonth <= asOfMonthStr);
  const valuationsUpToAsOf = valuations.filter(
    (v) => v.yearMonth <= asOfMonthStr,
  );
  const transactionsUpToAsOf = transactions.filter(
    (t) => t.yearMonth <= asOfMonthStr,
  );

  const balancesByMonth = BalanceCalculator.calculateAllAccountsUpToMonth(
    accounts,
    flowsUpToAsOf,
    transactionsUpToAsOf,
    asOfMonth,
  );
  const asOfBalances =
    balancesByMonth.get(asOfMonthStr) ??
    buildEmptyMonthlyFlowsResponse(asOfMonthStr);

  const portfolioOverview = PortfolioCalculator.calculatePortfolioOverview({
    vehicles,
    valuations: valuationsUpToAsOf,
    transactions: transactionsUpToAsOf,
    asOfMonth,
    range: "all",
    includeArchived: true,
  });

  const distribution = DistributionCalculator.calculateDistribution(
    asOfBalances.rows,
    portfolioOverview.positions
      .filter((pos) => pos.vehicle.startMonth <= asOfMonthStr)
      .map((pos) => ({
        type: pos.vehicle.type,
        institution: pos.vehicle.institution,
        currentValueCents: pos.currentValueCents,
      })),
    input.vehicleTypeLabels,
  );

  const bucketsOverview = BucketsCalculator.calculateOverview({
    accounts,
    flows: flowsUpToAsOf,
    vehicles,
    valuations: valuationsUpToAsOf,
    transactions: transactionsUpToAsOf,
    bucketTargets,
    asOfMonth,
  });

  return {
    asOfMonthStr,
    flowsUpToAsOf,
    valuationsUpToAsOf,
    transactionsUpToAsOf,
    balancesByMonth,
    asOfBalances,
    portfolioOverview,
    distribution,
    bucketsOverview,
  };
}

export class LedgerWorkbookBuilder {
  static build(input: BuildLedgerWorkbookInput): SpreadsheetWorkbook {
    if (input.asOfMonth.isAfter(input.currentMonth)) {
      throw new ValidationError(
        "El mes de corte del libro contable no puede ser posterior al mes actual.",
        {
          asOfMonth: input.asOfMonth.toString(),
          currentMonth: input.currentMonth.toString(),
        },
      );
    }

    const snap = buildLedgerSnapshots(input);
    const activeAccountsCount = input.accounts.filter(
      (acc) => acc.archivedAt === null && acc.startMonth <= snap.asOfMonthStr,
    ).length;
    const activeVehiclesCount = input.vehicles.filter(
      (veh) => veh.archivedAt === null && veh.startMonth <= snap.asOfMonthStr,
    ).length;

    return {
      sheets: [
        buildSummarySheet({
          asOfMonthStr: snap.asOfMonthStr,
          generatedAt: input.generatedAt,
          liquidityCents: snap.asOfBalances.totals.closingBalanceCents,
          portfolioOverview: snap.portfolioOverview,
          distribution: snap.distribution,
          bucketsOverview: snap.bucketsOverview,
          activeAccountsCount,
          activeVehiclesCount,
        }),
        buildAccountsSheet({
          accounts: input.accounts,
          flowsUpToAsOf: snap.flowsUpToAsOf,
          transactionsUpToAsOf: snap.transactionsUpToAsOf,
          balancesByMonth: snap.balancesByMonth,
          asOfMonth: input.asOfMonth,
          accountTypeLabels: input.accountTypeLabels,
        }),
        buildMonthlyFlowsSheet({
          balancesByMonth: snap.balancesByMonth,
          transactionsUpToAsOf: snap.transactionsUpToAsOf,
        }),
        buildVehiclesSheet(snap.portfolioOverview, input.vehicleTypeLabels),
        buildValuationsSheet(
          input.vehicles,
          snap.valuationsUpToAsOf,
          input.vehicleTypeLabels,
        ),
        buildTransactionsSheet(
          input.accounts,
          input.vehicles,
          snap.transactionsUpToAsOf,
        ),
        buildGoalsSheet({
          goals: input.goals,
          accounts: input.accounts,
          flowsUpToAsOf: snap.flowsUpToAsOf,
          vehicles: input.vehicles,
          valuationsUpToAsOf: snap.valuationsUpToAsOf,
          transactionsUpToAsOf: snap.transactionsUpToAsOf,
          asOfMonth: input.asOfMonth,
          vehicleTypeLabels: input.vehicleTypeLabels,
        }),
        buildBucketsSheet(snap.bucketsOverview),
      ],
    };
  }
}
