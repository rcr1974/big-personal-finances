import type { Account } from "@/domain/entities/Account";
import {
  DEFAULT_BUCKET_TARGETS,
  PATRIMONIAL_BUCKET_ORDER,
  type BucketTarget,
} from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BucketAnnualPerformanceCellDto,
  BucketAnnualPerformanceRowDto,
  BucketAssetItemDto,
  BucketRowDto,
  BucketsOverviewResponseDto,
} from "@/shared/contracts/buckets.contract";
import type {
  BucketRebalanceStatus,
  PatrimonialBucket,
} from "@/shared/contracts/enums.contract";

const BPS_SCALE_BIGINT = 10_000n;
const MIN_SIGNED_BPS_BIGINT = -1_000_000n;
const MAX_SIGNED_BPS_BIGINT = 1_000_000n;

type AnnualBucketGroupKey = PatrimonialBucket | "unassigned";

const ANNUAL_GROUP_KEYS: readonly AnnualBucketGroupKey[] = [
  ...PATRIMONIAL_BUCKET_ORDER,
  "unassigned",
] as const;

interface BucketMeta {
  readonly order: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

const BUCKET_META: Readonly<Record<PatrimonialBucket, BucketMeta>> = {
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

export interface CalculateBucketsOverviewInput {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly bucketTargets: readonly BucketTarget[];
  readonly asOfMonth: YearMonth;
}

interface AccountMonthSnapshot {
  readonly closingBalanceCents: number;
  readonly netMonthlyFlowCents: number;
  readonly isClosed: boolean;
}

interface GroupAnnualAccumulator {
  gainLossCents: bigint;
  weightedCapitalBaseScaled: bigint;
  endingValueCents: bigint;
  hasEstimatedValues: boolean;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function roundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (numerator === 0n) {
    return 0n;
  }
  const absNum = numerator < 0n ? -numerator : numerator;
  const roundedAbs = (absNum * 2n + denominator) / (2n * denominator);
  return numerator < 0n ? -roundedAbs : roundedAbs;
}

function computeShareBps(valueCents: number, totalPositiveCents: number): number {
  if (totalPositiveCents <= 0 || valueCents <= 0) {
    return 0;
  }
  const bps = roundHalfAwayFromZero(
    BigInt(valueCents) * BPS_SCALE_BIGINT,
    BigInt(totalPositiveCents),
  );
  return normalizeZero(Number(bps));
}

function computeWeightedKidStats(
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

  return {
    weightedKidHundredths,
    kidCoverageBps,
  };
}

function sortAssets(assets: readonly BucketAssetItemDto[]): BucketAssetItemDto[] {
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

function isAssetActiveInMonth(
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

function buildAccountCascades(
  accounts: readonly Account[],
  flows: readonly MonthlyFlow[],
  transactions: readonly CapitalTransaction[],
  asOfMonth: YearMonth,
): Map<string, Map<string, AccountMonthSnapshot>> {
  const flowsByAccountAndMonth = new Map<string, Map<string, MonthlyFlow>>();
  for (const flow of flows) {
    let byMonth = flowsByAccountAndMonth.get(flow.accountId);
    if (byMonth === undefined) {
      byMonth = new Map<string, MonthlyFlow>();
      flowsByAccountAndMonth.set(flow.accountId, byMonth);
    }
    byMonth.set(flow.yearMonth, flow);
  }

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
    const months = startMonth.rangeTo(asOfMonth);

    for (const month of months) {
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

function findEarliestStartMonth(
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

function createEmptyAccumulator(): GroupAnnualAccumulator {
  return {
    gainLossCents: 0n,
    weightedCapitalBaseScaled: 0n,
    endingValueCents: 0n,
    hasEstimatedValues: false,
  };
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

function calculateAnnualPerformance(
  accounts: readonly Account[],
  vehicles: readonly Vehicle[],
  valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>,
  transactions: readonly CapitalTransaction[],
  accountCascades: ReadonlyMap<string, ReadonlyMap<string, AccountMonthSnapshot>>,
  asOfMonth: YearMonth,
): BucketAnnualPerformanceRowDto[] {
  const earliestStartMonth = findEarliestStartMonth(accounts, vehicles);
  if (earliestStartMonth === null || asOfMonth.isBefore(earliestStartMonth)) {
    return [];
  }

  // Índice rápido de flujos netos mensuales por vehículo y año-mes (buy/switch entrante - sell/switch saliente)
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

  const rows: BucketAnnualPerformanceRowDto[] = [];

  for (let year = asOfMonth.year; year >= earliestStartMonth.year; year -= 1) {
    const isYtd = year === asOfMonth.year;
    const mEnd = isYtd ? asOfMonth : YearMonth.of(year, 12);
    const mEndStr = mEnd.toString();
    const periodMonths = mEnd.month;
    const twoM = BigInt(2 * periodMonths);
    const mPrev = YearMonth.of(year - 1, 12);
    const mPrevStr = mPrev.toString();

    const groupAccumulators = new Map<
      AnnualBucketGroupKey,
      GroupAnnualAccumulator
    >(ANNUAL_GROUP_KEYS.map((key) => [key, createEmptyAccumulator()]));
    const totalAcc = createEmptyAccumulator();

    const getGroupAcc = (
      bucketKey: PatrimonialBucket | null,
    ): GroupAnnualAccumulator => {
      const key: AnnualBucketGroupKey = bucketKey ?? "unassigned";
      const found = groupAccumulators.get(key);
      if (found !== undefined) {
        return found;
      }
      const created = createEmptyAccumulator();
      groupAccumulators.set(key, created);
      return created;
    };

    // 1. Vehículos: Gain = V_end - V_start - F_net; capital base Modified Dietz en escala 2*M
    for (const vehicle of vehicles) {
      const vStartYm = YearMonth.parse(vehicle.startMonth);
      if (vStartYm.isAfter(mEnd)) {
        continue;
      }

      const vVals = valuationsByVehicle.get(vehicle.id) ?? [];
      const resolvedEnd = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        vVals,
        mEnd,
      );
      const vEndBig = BigInt(resolvedEnd.valueCents);

      let vStartBig = 0n;
      let fNetBig = 0n;
      let weightedBaseBig = 0n;

      if (!vStartYm.isAfter(mPrev)) {
        const resolvedStart = PortfolioCalculator.resolveVehicleValueAtMonth(
          vehicle,
          vVals,
          mPrev,
        );
        vStartBig = BigInt(resolvedStart.valueCents);
        weightedBaseBig += vStartBig * twoM;
      } else {
        // Nacido dentro del año Y en el mes vStartYm.month (1..M)
        const initialBig = BigInt(vehicle.initialValueCents);
        fNetBig += initialBig;
        const startWeight = BigInt(2 * (periodMonths - vStartYm.month + 1));
        weightedBaseBig += initialBig * startWeight;
      }

      const txByMonth = vehicleTxByVehicleAndMonth.get(vehicle.id);
      if (txByMonth !== undefined) {
        for (let m = 1; m <= periodMonths; m += 1) {
          const ymStr = YearMonth.of(year, m).toString();
          const flowBig = txByMonth.get(ymStr);
          if (flowBig === undefined || flowBig === 0n) {
            continue;
          }
          fNetBig += flowBig;
          const midMonthWeight = BigInt(2 * (periodMonths - m) + 1);
          weightedBaseBig += flowBig * midMonthWeight;
        }
      }

      const gainBig = vEndBig - vStartBig - fNetBig;
      const isEstimatedAtEnd =
        isAssetActiveInMonth(vehicle.startMonth, vehicle.archivedAt, mEnd) &&
        resolvedEnd.isEstimated;

      const groupAcc = getGroupAcc(vehicle.bucketKey);
      groupAcc.gainLossCents += gainBig;
      groupAcc.weightedCapitalBaseScaled += weightedBaseBig;
      if (vEndBig > 0n) {
        groupAcc.endingValueCents += vEndBig;
      }
      if (isEstimatedAtEnd) {
        groupAcc.hasEstimatedValues = true;
      }

      totalAcc.gainLossCents += gainBig;
      totalAcc.weightedCapitalBaseScaled += weightedBaseBig;
      if (vEndBig > 0n) {
        totalAcc.endingValueCents += vEndBig;
      }
      if (isEstimatedAtEnd) {
        totalAcc.hasEstimatedValues = true;
      }
    }

    // 2. Cuentas bancarias: Gain = 0 €, pero saldo y flujos computan en capital base Modified Dietz
    for (const account of accounts) {
      const aStartYm = YearMonth.parse(account.startMonth);
      if (aStartYm.isAfter(mEnd)) {
        continue;
      }

      const cascade = accountCascades.get(account.id);
      let weightedBaseBig = 0n;

      if (!aStartYm.isAfter(mPrev)) {
        const prevClosing = cascade?.get(mPrevStr)?.closingBalanceCents ?? 0;
        if (prevClosing > 0) {
          weightedBaseBig += BigInt(prevClosing) * twoM;
        }
      } else if (account.initialBalanceCents > 0) {
        const startWeight = BigInt(2 * (periodMonths - aStartYm.month + 1));
        weightedBaseBig += BigInt(account.initialBalanceCents) * startWeight;
      }

      const firstActiveMonthInYear =
        aStartYm.year === year ? aStartYm.month : 1;
      for (let m = firstActiveMonthInYear; m <= periodMonths; m += 1) {
        const ymStr = YearMonth.of(year, m).toString();
        const snapshot = cascade?.get(ymStr);
        if (snapshot === undefined || snapshot.netMonthlyFlowCents === 0) {
          continue;
        }
        const midMonthWeight = BigInt(2 * (periodMonths - m) + 1);
        weightedBaseBig += BigInt(snapshot.netMonthlyFlowCents) * midMonthWeight;
      }

      const endSnapshot = cascade?.get(mEndStr);
      const endClosing = endSnapshot?.closingBalanceCents ?? 0;
      const endPositiveBig = endClosing > 0 ? BigInt(endClosing) : 0n;
      const isEstimatedAtEnd =
        isAssetActiveInMonth(account.startMonth, account.archivedAt, mEnd) &&
        !(endSnapshot?.isClosed ?? false);

      const groupAcc = getGroupAcc(account.bucketKey);
      groupAcc.weightedCapitalBaseScaled += weightedBaseBig;
      groupAcc.endingValueCents += endPositiveBig;
      if (isEstimatedAtEnd) {
        groupAcc.hasEstimatedValues = true;
      }

      totalAcc.weightedCapitalBaseScaled += weightedBaseBig;
      totalAcc.endingValueCents += endPositiveBig;
      if (isEstimatedAtEnd) {
        totalAcc.hasEstimatedValues = true;
      }
    }

    const safetyCell = finalizeAnnualCell(
      groupAccumulators.get("safety_liquidity") ?? createEmptyAccumulator(),
      periodMonths,
    );
    const defensiveCell = finalizeAnnualCell(
      groupAccumulators.get("defensive_income") ?? createEmptyAccumulator(),
      periodMonths,
    );
    const growthCell = finalizeAnnualCell(
      groupAccumulators.get("liquid_growth") ?? createEmptyAccumulator(),
      periodMonths,
    );
    const alternativesCell = finalizeAnnualCell(
      groupAccumulators.get("alternatives_illiquid") ?? createEmptyAccumulator(),
      periodMonths,
    );
    const unassignedCell = finalizeAnnualCell(
      groupAccumulators.get("unassigned") ?? createEmptyAccumulator(),
      periodMonths,
    );
    const totalCell = finalizeAnnualCell(totalAcc, periodMonths);

    rows.push({
      year,
      isYtd,
      asOfMonth: mEndStr,
      byBucket: {
        safety_liquidity: safetyCell,
        defensive_income: defensiveCell,
        liquid_growth: growthCell,
        alternatives_illiquid: alternativesCell,
        unassigned: unassignedCell,
      },
      total: totalCell,
    });
  }

  return rows;
}

export class BucketsCalculator {
  static calculateOverview(
    input: CalculateBucketsOverviewInput,
  ): BucketsOverviewResponseDto {
    const {
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      asOfMonth,
    } = input;
    const asOfMonthStr = asOfMonth.toString();

    const valuationsByVehicle = new Map<string, Valuation[]>();
    for (const val of valuations) {
      const list = valuationsByVehicle.get(val.vehicleId);
      if (list !== undefined) {
        list.push(val);
      } else {
        valuationsByVehicle.set(val.vehicleId, [val]);
      }
    }

    const accountCascades = buildAccountCascades(
      accounts,
      flows,
      transactions,
      asOfMonth,
    );

    // 1. Evaluar activos activos (archivedAt === null) a fecha asOfMonth
    const activeRawAssets: Array<{
      readonly assetKind: "account" | "vehicle";
      readonly id: string;
      readonly name: string;
      readonly institution: string;
      readonly assetType: Account["type"] | Vehicle["type"];
      readonly bucketKey: PatrimonialBucket | null;
      readonly kidRiskLevel: number | null;
      readonly valueCents: number;
      readonly isEstimated: boolean;
    }> = [];

    let activeAccountsCount = 0;
    let activeVehiclesCount = 0;
    let totalPositiveAssets = Money.zero();

    for (const account of accounts) {
      if (account.archivedAt !== null) {
        continue;
      }
      activeAccountsCount += 1;

      const snapshot = accountCascades.get(account.id)?.get(asOfMonthStr);
      const closingBalanceCents = snapshot?.closingBalanceCents ?? 0;
      const isEstimated = snapshot !== undefined ? !snapshot.isClosed : false;

      if (closingBalanceCents > 0) {
        totalPositiveAssets = totalPositiveAssets.add(
          Money.fromCents(closingBalanceCents),
        );
      }

      activeRawAssets.push({
        assetKind: "account",
        id: account.id,
        name: account.name,
        institution: account.institution,
        assetType: account.type,
        bucketKey: account.bucketKey,
        kidRiskLevel: account.kidRiskLevel,
        valueCents: closingBalanceCents,
        isEstimated,
      });
    }

    for (const vehicle of vehicles) {
      if (vehicle.archivedAt !== null) {
        continue;
      }
      activeVehiclesCount += 1;

      const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
        vehicle,
        valuationsByVehicle.get(vehicle.id) ?? [],
        asOfMonth,
      );

      if (resolved.valueCents > 0) {
        totalPositiveAssets = totalPositiveAssets.add(
          Money.fromCents(resolved.valueCents),
        );
      }

      activeRawAssets.push({
        assetKind: "vehicle",
        id: vehicle.id,
        name: vehicle.name,
        institution: vehicle.institution,
        assetType: vehicle.type,
        bucketKey: vehicle.bucketKey,
        kidRiskLevel: vehicle.kidRiskLevel,
        valueCents: resolved.valueCents,
        isEstimated: resolved.isEstimated,
      });
    }

    const totalPositiveAssetsCents = totalPositiveAssets.cents;
    const hasData = totalPositiveAssetsCents > 0;

    // 2. Construir DTOs con shareBps
    const allAssignableAssets = sortAssets(
      activeRawAssets.map((item) => ({
        ...item,
        shareBps: computeShareBps(item.valueCents, totalPositiveAssetsCents),
      })),
    );

    const positiveAssets = allAssignableAssets.filter(
      (item) => item.valueCents > 0,
    );

    const positiveByBucket = new Map<PatrimonialBucket, BucketAssetItemDto[]>(
      PATRIMONIAL_BUCKET_ORDER.map((key) => [key, []]),
    );
    const unassignedAssets: BucketAssetItemDto[] = [];
    let missingKidAssetsCount = 0;

    for (const asset of positiveAssets) {
      if (asset.kidRiskLevel === null) {
        missingKidAssetsCount += 1;
      }
      if (asset.bucketKey === null) {
        unassignedAssets.push(asset);
      } else {
        positiveByBucket.get(asset.bucketKey)?.push(asset);
      }
    }

    // 3. Resolver objetivos (custom o defaults deterministas)
    const customTargetMap = new Map<PatrimonialBucket, BucketTarget>();
    for (const target of bucketTargets) {
      customTargetMap.set(target.bucketKey, target);
    }
    const hasCustomTargets = customTargetMap.size > 0;

    let rebalanceRequiredCount = 0;
    let maxAbsDeviationBucketKey: PatrimonialBucket | null = null;
    let maxAbsDeviationBps: number | null = null;

    const buckets: BucketRowDto[] = PATRIMONIAL_BUCKET_ORDER.map((bucketKey) => {
      const meta = BUCKET_META[bucketKey];
      const customTarget = customTargetMap.get(bucketKey);
      const defaultTarget = DEFAULT_BUCKET_TARGETS[bucketKey];
      const targetBps = customTarget?.targetBps ?? defaultTarget.targetBps;
      const toleranceBps =
        customTarget?.toleranceBps ?? defaultTarget.toleranceBps;

      const assets = positiveByBucket.get(bucketKey) ?? [];
      let actualValue = Money.zero();
      for (const asset of assets) {
        actualValue = actualValue.add(Money.fromCents(asset.valueCents));
      }
      const actualValueCents = actualValue.cents;

      const actualBps = computeShareBps(
        actualValueCents,
        totalPositiveAssetsCents,
      );
      const deviationBps = normalizeZero(actualBps - targetBps);
      const targetValueCents =
        totalPositiveAssetsCents > 0
          ? normalizeZero(
              Number(
                roundHalfAwayFromZero(
                  BigInt(totalPositiveAssetsCents) * BigInt(targetBps),
                  BPS_SCALE_BIGINT,
                ),
              ),
            )
          : 0;
      const suggestedAdjustmentCents = normalizeZero(
        targetValueCents - actualValueCents,
      );

      const status: BucketRebalanceStatus =
        hasData && Math.abs(deviationBps) > toleranceBps
          ? "rebalance_required"
          : "on_target";

      if (status === "rebalance_required") {
        rebalanceRequiredCount += 1;
      }

      if (hasData) {
        if (
          maxAbsDeviationBps === null ||
          Math.abs(deviationBps) > Math.abs(maxAbsDeviationBps)
        ) {
          maxAbsDeviationBucketKey = bucketKey;
          maxAbsDeviationBps = deviationBps;
        }
      }

      const kidStats = computeWeightedKidStats(assets, actualValueCents);

      return {
        bucketKey,
        order: meta.order,
        label: meta.label,
        shortLabel: meta.shortLabel,
        description: meta.description,
        actualValueCents,
        actualBps,
        targetBps,
        toleranceBps,
        deviationBps,
        targetValueCents,
        suggestedAdjustmentCents,
        status,
        weightedKidHundredths: kidStats.weightedKidHundredths,
        kidCoverageBps: kidStats.kidCoverageBps,
        assetsCount: assets.length,
        assets,
      };
    });

    let unassignedValue = Money.zero();
    for (const asset of unassignedAssets) {
      unassignedValue = unassignedValue.add(Money.fromCents(asset.valueCents));
    }
    const unassignedValueCents = unassignedValue.cents;
    const unassignedShareBps = computeShareBps(
      unassignedValueCents,
      totalPositiveAssetsCents,
    );

    const globalKidStats = computeWeightedKidStats(
      positiveAssets,
      totalPositiveAssetsCents,
    );

    // 4. Tabla anual YTD + histórico (Modified Dietz en BigInt)
    const annualPerformance = calculateAnnualPerformance(
      accounts,
      vehicles,
      valuationsByVehicle,
      transactions,
      accountCascades,
      asOfMonth,
    );

    const ytdRow = annualPerformance[0];
    const ytdYear = ytdRow?.year ?? asOfMonth.year;
    const ytdReturnBps = ytdRow?.total.returnBps ?? null;
    const ytdGainLossCents = ytdRow?.total.gainLossCents ?? 0;

    return {
      asOfMonth: asOfMonthStr,
      hasData,
      hasCustomTargets,
      kpis: {
        totalPositiveAssetsCents,
        activeAccountsCount,
        activeVehiclesCount,
        rebalanceRequiredCount,
        maxAbsDeviationBucketKey,
        maxAbsDeviationBps,
        weightedKidHundredths: globalKidStats.weightedKidHundredths,
        kidCoverageBps: globalKidStats.kidCoverageBps,
        unassignedAssetsCount: unassignedAssets.length,
        unassignedValueCents,
        missingKidAssetsCount,
        ytdYear,
        ytdReturnBps,
        ytdGainLossCents,
      },
      buckets,
      unassigned: {
        valueCents: unassignedValueCents,
        shareBps: unassignedShareBps,
        assetsCount: unassignedAssets.length,
        assets: unassignedAssets,
      },
      allAssignableAssets,
      annualPerformance,
    };
  }
}
