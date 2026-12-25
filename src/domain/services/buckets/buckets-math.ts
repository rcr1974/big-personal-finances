import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BucketAssetItemDto } from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";

export const BPS_SCALE_BIGINT = 10_000n;

export interface BucketMeta {
  readonly order: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export const BUCKET_META: Readonly<Record<PatrimonialBucket, BucketMeta>> = {
  safety_liquidity: {
    order: 1,
    label: "Cubo 1: Seguridad y liquidez",
    shortLabel: "Seguridad y liquidez",
    description:
      "Cuentas corrientes, remuneradas, efectivo y liquidez inmediata para emergencias.",
  },
  defensive_income: {
    order: 2,
    label: "Cubo 2: Renta defensiva y generación de renta",
    shortLabel: "Renta defensiva",
    description:
      "Renta fija, fondos monetarios y activos orientados a estabilidad y generación de rentas.",
  },
  liquid_growth: {
    order: 3,
    label: "Cubo 3: Crecimiento líquido",
    shortLabel: "Crecimiento líquido",
    description:
      "Renta variable líquida (fondos indexados, ETFs y acciones) para crecimiento a largo plazo.",
  },
  alternatives_illiquid: {
    order: 4,
    label: "Cubo 4: Alternativos e ilíquidos",
    shortLabel: "Alternativos e ilíquidos",
    description:
      "Planes de pensiones, activos alternativos o posiciones con menor liquidez inmediata.",
  },
};

export interface AccountMonthSnapshot {
  readonly closingBalanceCents: number;
  readonly netMonthlyFlowCents: number;
  readonly isClosed: boolean;
}

export function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function roundHalfAwayFromZero(
  numerator: bigint,
  denominator: bigint,
): bigint {
  if (numerator === 0n) {
    return 0n;
  }
  const absNum = numerator < 0n ? -numerator : numerator;
  const roundedAbs = (absNum * 2n + denominator) / (2n * denominator);
  return numerator < 0n ? -roundedAbs : roundedAbs;
}

export function computeShareBps(
  valueCents: number,
  totalPositiveCents: number,
): number {
  if (totalPositiveCents <= 0 || valueCents <= 0) {
    return 0;
  }
  const bps = roundHalfAwayFromZero(
    BigInt(valueCents) * BPS_SCALE_BIGINT,
    BigInt(totalPositiveCents),
  );
  return normalizeZero(Number(bps));
}

export function computeWeightedKidStats(
  assets: readonly BucketAssetItemDto[],
  groupTotalCents: number,
): {
  readonly weightedKidHundredths: number | null;
  readonly kidCoverageBps: number;
} {
  let coveredValue = 0n;
  let weightedSum = 0n;

  for (const asset of assets) {
    if (asset.valueCents <= 0 || asset.kidRiskLevel === null) {
      continue;
    }
    const valBig = BigInt(asset.valueCents);
    coveredValue += valBig;
    weightedSum += valBig * BigInt(asset.kidRiskLevel) * 100n;
  }

  if (coveredValue === 0n || groupTotalCents <= 0) {
    return {
      weightedKidHundredths: null,
      kidCoverageBps: 0,
    };
  }

  const weightedKidHundredths = normalizeZero(
    Number(roundHalfAwayFromZero(weightedSum, coveredValue)),
  );
  const kidCoverageBps = normalizeZero(
    Number(
      roundHalfAwayFromZero(
        coveredValue * BPS_SCALE_BIGINT,
        BigInt(groupTotalCents),
      ),
    ),
  );

  return { weightedKidHundredths, kidCoverageBps };
}

export function sortAssets(
  assets: readonly BucketAssetItemDto[],
): BucketAssetItemDto[] {
  return [...assets].sort((a, b) => {
    if (a.valueCents !== b.valueCents) {
      return b.valueCents - a.valueCents;
    }
    const nameCmp = a.name.localeCompare(b.name, "es-ES");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

export function isAssetActiveInMonth(
  startMonthStr: string,
  archivedAt: string | null,
  targetMonth: YearMonth,
): boolean {
  const startMonth = YearMonth.parse(startMonthStr);
  if (targetMonth.isBefore(startMonth)) {
    return false;
  }
  if (archivedAt === null) {
    return true;
  }
  const archivedMonth = YearMonth.fromIsoDate(archivedAt.slice(0, 10));
  return !archivedMonth.isBefore(targetMonth);
}

export function groupValuationsByVehicle(
  valuations: readonly Valuation[],
): Map<string, Valuation[]> {
  const valuationsByVehicle = new Map<string, Valuation[]>();
  for (const val of valuations) {
    const list = valuationsByVehicle.get(val.vehicleId);
    if (list !== undefined) {
      list.push(val);
    } else {
      valuationsByVehicle.set(val.vehicleId, [val]);
    }
  }
  return valuationsByVehicle;
}

function indexFlowsByAccountAndMonth(
  flows: readonly MonthlyFlow[],
): Map<string, Map<string, MonthlyFlow>> {
  const flowsByAccountAndMonth = new Map<string, Map<string, MonthlyFlow>>();
  for (const flow of flows) {
    let byMonth = flowsByAccountAndMonth.get(flow.accountId);
    if (byMonth === undefined) {
      byMonth = new Map<string, MonthlyFlow>();
      flowsByAccountAndMonth.set(flow.accountId, byMonth);
    }
    byMonth.set(flow.yearMonth, flow);
  }
  return flowsByAccountAndMonth;
}

function indexNetAccountTransactions(
  transactions: readonly CapitalTransaction[],
): Map<string, Map<string, Money>> {
  const netTxByAccountAndMonth = new Map<string, Map<string, Money>>();
  const addAccountTx = (
    accountId: string,
    yearMonth: string,
    delta: Money,
  ): void => {
    let byMonth = netTxByAccountAndMonth.get(accountId);
    if (byMonth === undefined) {
      byMonth = new Map<string, Money>();
      netTxByAccountAndMonth.set(accountId, byMonth);
    }
    const prev = byMonth.get(yearMonth) ?? Money.zero();
    byMonth.set(yearMonth, prev.add(delta));
  };

  for (const tx of transactions) {
    const amount = Money.fromCents(tx.amountCents);
    if (tx.targetAccountId !== null) {
      addAccountTx(tx.targetAccountId, tx.yearMonth, amount);
    }
    if (tx.sourceAccountId !== null) {
      addAccountTx(tx.sourceAccountId, tx.yearMonth, amount.negate());
    }
  }
  return netTxByAccountAndMonth;
}

export function buildAccountCascades(
  accounts: readonly Account[],
  flows: readonly MonthlyFlow[],
  transactions: readonly CapitalTransaction[],
  asOfMonth: YearMonth,
): Map<string, Map<string, AccountMonthSnapshot>> {
  const flowsByAccountAndMonth = indexFlowsByAccountAndMonth(flows);
  const netTxByAccountAndMonth = indexNetAccountTransactions(transactions);
  const cascades = new Map<string, Map<string, AccountMonthSnapshot>>();

  for (const account of accounts) {
    const byMonth = new Map<string, AccountMonthSnapshot>();
    cascades.set(account.id, byMonth);

    const startMonth = YearMonth.parse(account.startMonth);
    if (asOfMonth.isBefore(startMonth)) {
      continue;
    }

    const accountFlows = flowsByAccountAndMonth.get(account.id);
    const accountTxs = netTxByAccountAndMonth.get(account.id);

    let runningBalance = Money.fromCents(account.initialBalanceCents);
    for (const month of startMonth.rangeTo(asOfMonth)) {
      const ymStr = month.toString();
      const flow = accountFlows?.get(ymStr);

      const income = Money.fromCents(flow?.incomeCents ?? 0);
      const expense = Money.fromCents(flow?.expenseCents ?? 0);
      const adjustment = Money.fromCents(flow?.adjustmentCents ?? 0);
      const netCapitalMovements = accountTxs?.get(ymStr) ?? Money.zero();

      const netMonthlyFlow = income
        .subtract(expense)
        .add(netCapitalMovements)
        .add(adjustment);

      runningBalance = runningBalance.add(netMonthlyFlow);

      byMonth.set(ymStr, {
        closingBalanceCents: runningBalance.cents,
        netMonthlyFlowCents: netMonthlyFlow.cents,
        isClosed: flow?.isClosed ?? false,
      });
    }
  }

  return cascades;
}

export function findEarliestStartMonth(
  accounts: readonly Account[],
  vehicles: readonly Vehicle[],
): YearMonth | null {
  let earliest: YearMonth | null = null;

  for (const account of accounts) {
    const start = YearMonth.parse(account.startMonth);
    if (earliest === null || start.isBefore(earliest)) {
      earliest = start;
    }
  }

  for (const vehicle of vehicles) {
    const start = YearMonth.parse(vehicle.startMonth);
    if (earliest === null || start.isBefore(earliest)) {
      earliest = start;
    }
  }

  return earliest;
}
