import type { XRaySectorWeight } from "@/shared/contracts/xray.contract";

const MAX_WEIGHT_BPS = 10_000;

export interface AssetAllocationBps {
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
}

interface HamiltonEntry {
  readonly index: number;
  readonly weight: number;
  readonly floor: number;
  readonly remainder: bigint;
}

/**
 * Escala proporcionalmente un vector de pesos positivos en bps cuando su suma
 * supera `maxTotalBps` (10.000 = 100,00%), usando el método de resto mayor
 * (Hamilton) con aritmética entera exacta (`bigint`).
 *
 * Si la suma ya es <= `maxTotalBps`, devuelve los valores intactos sin escalar
 * al alza (un instrumento puede reportar pesos parciales o tener liquidez).
 */
export function normalizeBpsVectorToCap(
  weights: readonly number[],
  maxTotalBps: number = MAX_WEIGHT_BPS,
): number[] {
  const total = weights.reduce((acc, w) => acc + (w > 0 ? w : 0), 0);
  if (total <= maxTotalBps || total <= 0) {
    return [...weights];
  }

  const capBig = BigInt(maxTotalBps);
  const totalBig = BigInt(total);
  const entries: HamiltonEntry[] = [];
  let floorSum = 0;

  for (let i = 0; i < weights.length; i += 1) {
    const w = weights[i] ?? 0;
    if (w <= 0) {
      continue;
    }
    const numerator = BigInt(w) * capBig;
    const floor = Number(numerator / totalBig);
    const remainder = numerator % totalBig;
    floorSum += floor;
    entries.push({ index: i, weight: w, floor, remainder });
  }

  const remaining = maxTotalBps - floorSum;
  const ranked = [...entries].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    if (b.weight !== a.weight) {
      return b.weight - a.weight;
    }
    return a.index - b.index;
  });

  const result = weights.map((w) => (w > 0 ? 0 : w));
  for (const entry of entries) {
    result[entry.index] = entry.floor;
  }
  for (let i = 0; i < remaining && i < ranked.length; i += 1) {
    const target = ranked[i];
    if (target !== undefined) {
      result[target.index] = (result[target.index] ?? 0) + 1;
    }
  }

  return result;
}

export function normalizeSectorWeightsToCap(
  sectors: readonly XRaySectorWeight[],
): XRaySectorWeight[] {
  const sorted = [...sectors]
    .map((item) => ({ sector: item.sector, weightBps: item.weightBps }))
    .sort(
      (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
    );

  const normalizedWeights = normalizeBpsVectorToCap(
    sorted.map((item) => item.weightBps),
  );

  const result: XRaySectorWeight[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    const weightBps = normalizedWeights[i] ?? 0;
    if (item !== undefined && weightBps > 0) {
      result.push({ sector: item.sector, weightBps });
    }
  }

  return result.sort(
    (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
  );
}

export function normalizeAssetAllocationToCap<T extends AssetAllocationBps>(
  allocation: T,
): T {
  const rawVector = [
    allocation.stockBps ?? 0,
    allocation.bondBps ?? 0,
    allocation.cashBps ?? 0,
    allocation.otherBps ?? 0,
  ];
  const total = rawVector.reduce((acc, w) => acc + (w > 0 ? w : 0), 0);
  if (total <= MAX_WEIGHT_BPS) {
    return allocation;
  }

  const [stock, bond, cash, other] = normalizeBpsVectorToCap(rawVector);
  return {
    ...allocation,
    stockBps: allocation.stockBps === null ? null : (stock ?? 0),
    bondBps: allocation.bondBps === null ? null : (bond ?? 0),
    cashBps: allocation.cashBps === null ? null : (cash ?? 0),
    otherBps: allocation.otherBps === null ? null : (other ?? 0),
  };
}

export function normalizeHoldingsWeightsToCap<
  T extends { readonly weightBps: number },
>(holdings: readonly T[]): T[] {
  const normalizedWeights = normalizeBpsVectorToCap(
    holdings.map((item) => item.weightBps),
  );
  const result: T[] = [];
  for (let i = 0; i < holdings.length; i += 1) {
    const item = holdings[i];
    const weightBps = normalizedWeights[i] ?? 0;
    if (item !== undefined && weightBps > 0) {
      result.push(
        weightBps === item.weightBps ? item : { ...item, weightBps },
      );
    }
  }
  return result;
}
