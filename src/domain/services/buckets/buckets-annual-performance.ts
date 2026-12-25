import type { Account } from "@/domain/entities/Account";
import { PATRIMONIAL_BUCKET_ORDER } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BucketAnnualPerformanceCellDto,
  BucketAnnualPerformanceRowDto,
} from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import {
  BPS_SCALE_BIGINT,
  findEarliestStartMonth,
  isAssetActiveInMonth,
  normalizeZero,
  roundHalfAwayFromZero,
  type AccountMonthSnapshot,
} from "./buckets-math";

const MIN_SIGNED_BPS_BIGINT = -1_000_000n;
const MAX_SIGNED_BPS_BIGINT = 1_000_000n;

type AnnualBucketGroupKey = PatrimonialBucket | "unassigned";

const ANNUAL_GROUP_KEYS: readonly AnnualBucketGroupKey[] = [
  ...PATRIMONIAL_BUCKET_ORDER,
  "unassigned",
] as const;

interface GroupAnnualAccumulator {
  gainLossCents: bigint;
  weightedCapitalBaseScaled: bigint;
  endingValueCents: bigint;
  hasEstimatedValues: boolean;
}

interface AnnualPeriodContext {
  readonly year: number;
  readonly mEnd: YearMonth;
  readonly mEndStr: string;
  readonly mPrev: YearMonth;
  readonly mPrevStr: string;
  readonly periodMonths: number;
  readonly twoM: bigint;
}

export interface CalculateAnnualPerformanceParams {
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly transactions: readonly CapitalTransaction[];
  readonly accountCascades: ReadonlyMap<
    string,
    ReadonlyMap<string, AccountMonthSnapshot>
  >;
  readonly asOfMonth: YearMonth;
}

function createEmptyAccumulator(): GroupAnnualAccumulator {
  return {
    gainLossCents: 0n,
    weightedCapitalBaseScaled: 0n,
    endingValueCents: 0n,
    hasEstimatedValues: false,
  };
}

function buildVehicleTxIndex(
  transactions: readonly CapitalTransaction[],
): Map<string, Map<string, bigint>> {
  const vehicleTxByVehicleAndMonth = new Map<string, Map<string, bigint>>();
  const addVehicleTx = (
    vehicleId: string,
    yearMonth: string,
    deltaCents: bigint,
  ): void => {
    let byMonth = vehicleTxByVehicleAndMonth.get(vehicleId);
    if (byMonth === undefined) {
      byMonth = new Map<string, bigint>();
      vehicleTxByVehicleAndMonth.set(vehicleId, byMonth);
    }
    byMonth.set(yearMonth, (byMonth.get(yearMonth) ?? 0n) + deltaCents);
  };

  for (const tx of transactions) {
    const amountBig = BigInt(tx.amountCents);
    if (
      (tx.type === "buy" || tx.type === "switch") &&
      tx.targetVehicleId !== null
    ) {
      addVehicleTx(tx.targetVehicleId, tx.yearMonth, amountBig);
    }
    if (
      (tx.type === "sell" || tx.type === "switch") &&
      tx.sourceVehicleId !== null
    ) {
      addVehicleTx(tx.sourceVehicleId, tx.yearMonth, -amountBig);
    }
  }
  return vehicleTxByVehicleAndMonth;
}

function getOrCreateGroupAcc(
  groupAccumulators: Map<AnnualBucketGroupKey, GroupAnnualAccumulator>,
  bucketKey: PatrimonialBucket | null,
): GroupAnnualAccumulator {
  const key: AnnualBucketGroupKey = bucketKey ?? "unassigned";
  const found = groupAccumulators.get(key);
  if (found !== undefined) {
    return found;
  }
  const created = createEmptyAccumulator();
  groupAccumulators.set(key, created);
  return created;
}

function applyContributionToAccumulators(
  groupAcc: GroupAnnualAccumulator,
  totalAcc: GroupAnnualAccumulator,
  contribution: {
    readonly gainBig: bigint;
    readonly weightedBaseBig: bigint;
    readonly endingPositiveBig: bigint;
    readonly isEstimatedAtEnd: boolean;
  },
): void {
  for (const target of [groupAcc, totalAcc]) {
    target.gainLossCents += contribution.gainBig;
    target.weightedCapitalBaseScaled += contribution.weightedBaseBig;
    target.endingValueCents += contribution.endingPositiveBig;
    if (contribution.isEstimatedAtEnd) {
      target.hasEstimatedValues = true;
    }
  }
}

function accumulateVehicleYearPerformance(params: {
  readonly vehicle: Vehicle;
  readonly period: AnnualPeriodContext;
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly vehicleTxByVehicleAndMonth: ReadonlyMap<
    string,
    ReadonlyMap<string, bigint>
  >;
  readonly groupAccumulators: Map<AnnualBucketGroupKey, GroupAnnualAccumulator>;
  readonly totalAcc: GroupAnnualAccumulator;
}): void {
  const {
    vehicle,
    period,
    valuationsByVehicle,
    vehicleTxByVehicleAndMonth,
    groupAccumulators,
    totalAcc,
  } = params;
  const vStartYm = YearMonth.parse(vehicle.startMonth);
  if (vStartYm.isAfter(period.mEnd)) {
    return;
  }

  const vVals = valuationsByVehicle.get(vehicle.id) ?? [];
  const resolvedEnd = PortfolioCalculator.resolveVehicleValueAtMonth(
    vehicle,
    vVals,
    period.mEnd,
  );
  const vEndBig = BigInt(resolvedEnd.valueCents);

  let vStartBig = 0n;
  let fNetBig = 0n;
  let weightedBaseBig = 0n;

  if (!vStartYm.isAfter(period.mPrev)) {
    const resolvedStart = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      vVals,
      period.mPrev,
    );
    vStartBig = BigInt(resolvedStart.valueCents);
    weightedBaseBig += vStartBig * period.twoM;
  } else {
    const initialBig = BigInt(vehicle.initialValueCents);
    fNetBig += initialBig;
    const startWeight = BigInt(2 * (period.periodMonths - vStartYm.month + 1));
    weightedBaseBig += initialBig * startWeight;
  }

  const txByMonth = vehicleTxByVehicleAndMonth.get(vehicle.id);
  if (txByMonth !== undefined) {
    for (let m = 1; m <= period.periodMonths; m += 1) {
      const ymStr = YearMonth.of(period.year, m).toString();
      const flowBig = txByMonth.get(ymStr);
      if (flowBig === undefined || flowBig === 0n) {
        continue;
      }
      fNetBig += flowBig;
      const midMonthWeight = BigInt(2 * (period.periodMonths - m) + 1);
      weightedBaseBig += flowBig * midMonthWeight;
    }
  }

  const groupAcc = getOrCreateGroupAcc(groupAccumulators, vehicle.bucketKey);
  applyContributionToAccumulators(groupAcc, totalAcc, {
    gainBig: vEndBig - vStartBig - fNetBig,
    weightedBaseBig,
    endingPositiveBig: vEndBig > 0n ? vEndBig : 0n,
    isEstimatedAtEnd:
      isAssetActiveInMonth(vehicle.startMonth, vehicle.archivedAt, period.mEnd) &&
      resolvedEnd.isEstimated,
  });
}

function accumulateAccountYearPerformance(params: {
  readonly account: Account;
  readonly period: AnnualPeriodContext;
  readonly accountCascades: ReadonlyMap<
    string,
    ReadonlyMap<string, AccountMonthSnapshot>
  >;
  readonly groupAccumulators: Map<AnnualBucketGroupKey, GroupAnnualAccumulator>;
  readonly totalAcc: GroupAnnualAccumulator;
}): void {
  const { account, period, accountCascades, groupAccumulators, totalAcc } =
    params;
  const aStartYm = YearMonth.parse(account.startMonth);
  if (aStartYm.isAfter(period.mEnd)) {
    return;
  }

  const cascade = accountCascades.get(account.id);
  let weightedBaseBig = 0n;

  if (!aStartYm.isAfter(period.mPrev)) {
    const prevClosing =
      cascade?.get(period.mPrevStr)?.closingBalanceCents ?? 0;
    if (prevClosing > 0) {
      weightedBaseBig += BigInt(prevClosing) * period.twoM;
    }
  } else if (account.initialBalanceCents > 0) {
    const startWeight = BigInt(2 * (period.periodMonths - aStartYm.month + 1));
    weightedBaseBig += BigInt(account.initialBalanceCents) * startWeight;
  }

  const firstActiveMonthInYear =
    aStartYm.year === period.year ? aStartYm.month : 1;
  for (let m = firstActiveMonthInYear; m <= period.periodMonths; m += 1) {
    const ymStr = YearMonth.of(period.year, m).toString();
    const snapshot = cascade?.get(ymStr);
    if (snapshot === undefined || snapshot.netMonthlyFlowCents === 0) {
      continue;
    }
    const midMonthWeight = BigInt(2 * (period.periodMonths - m) + 1);
    weightedBaseBig += BigInt(snapshot.netMonthlyFlowCents) * midMonthWeight;
  }

  const endSnapshot = cascade?.get(period.mEndStr);
  const endClosing = endSnapshot?.closingBalanceCents ?? 0;
  const groupAcc = getOrCreateGroupAcc(groupAccumulators, account.bucketKey);

  applyContributionToAccumulators(groupAcc, totalAcc, {
    gainBig: 0n,
    weightedBaseBig,
    endingPositiveBig: endClosing > 0 ? BigInt(endClosing) : 0n,
    isEstimatedAtEnd:
      isAssetActiveInMonth(account.startMonth, account.archivedAt, period.mEnd) &&
      !(endSnapshot?.isClosed ?? false),
  });
}

function finalizeAnnualCell(
  acc: GroupAnnualAccumulator,
  periodMonths: number,
): BucketAnnualPerformanceCellDto {
  let returnBps: number | null = null;
  if (acc.weightedCapitalBaseScaled > 0n) {
    const rawBps = roundHalfAwayFromZero(
      acc.gainLossCents * BPS_SCALE_BIGINT * BigInt(2 * periodMonths),
      acc.weightedCapitalBaseScaled,
    );
    if (
      rawBps >= MIN_SIGNED_BPS_BIGINT &&
      rawBps <= MAX_SIGNED_BPS_BIGINT
    ) {
      returnBps = normalizeZero(Number(rawBps));
    }
  }

  return {
    gainLossCents: normalizeZero(Number(acc.gainLossCents)),
    returnBps,
    endingValueCents: normalizeZero(Number(acc.endingValueCents)),
    hasEstimatedValues: acc.hasEstimatedValues,
  };
}

export function calculateAnnualPerformance(
  params: CalculateAnnualPerformanceParams,
): BucketAnnualPerformanceRowDto[] {
  const {
    accounts,
    vehicles,
    valuationsByVehicle,
    transactions,
    accountCascades,
    asOfMonth,
  } = params;
  const earliestStartMonth = findEarliestStartMonth(accounts, vehicles);
  if (earliestStartMonth === null || asOfMonth.isBefore(earliestStartMonth)) {
    return [];
  }

  const vehicleTxByVehicleAndMonth = buildVehicleTxIndex(transactions);
  const rows: BucketAnnualPerformanceRowDto[] = [];

  for (let year = asOfMonth.year; year >= earliestStartMonth.year; year -= 1) {
    const isYtd = year === asOfMonth.year;
    const mEnd = isYtd ? asOfMonth : YearMonth.of(year, 12);
    const mPrev = YearMonth.of(year - 1, 12);
    const period: AnnualPeriodContext = {
      year,
      mEnd,
      mEndStr: mEnd.toString(),
      mPrev,
      mPrevStr: mPrev.toString(),
      periodMonths: mEnd.month,
      twoM: BigInt(2 * mEnd.month),
    };

    const groupAccumulators = new Map<
      AnnualBucketGroupKey,
      GroupAnnualAccumulator
    >(ANNUAL_GROUP_KEYS.map((key) => [key, createEmptyAccumulator()]));
    const totalAcc = createEmptyAccumulator();

    for (const vehicle of vehicles) {
      accumulateVehicleYearPerformance({
        vehicle,
        period,
        valuationsByVehicle,
        vehicleTxByVehicleAndMonth,
        groupAccumulators,
        totalAcc,
      });
    }

    for (const account of accounts) {
      accumulateAccountYearPerformance({
        account,
        period,
        accountCascades,
        groupAccumulators,
        totalAcc,
      });
    }

    const cellFor = (key: AnnualBucketGroupKey): BucketAnnualPerformanceCellDto =>
      finalizeAnnualCell(
        groupAccumulators.get(key) ?? createEmptyAccumulator(),
        period.periodMonths,
      );

    rows.push({
      year,
      isYtd,
      asOfMonth: period.mEndStr,
      byBucket: {
        safety_liquidity: cellFor("safety_liquidity"),
        defensive_income: cellFor("defensive_income"),
        liquid_growth: cellFor("liquid_growth"),
        alternatives_illiquid: cellFor("alternatives_illiquid"),
        unassigned: cellFor("unassigned"),
      },
      total: finalizeAnnualCell(totalAcc, period.periodMonths),
    });
  }

  return rows;
}
