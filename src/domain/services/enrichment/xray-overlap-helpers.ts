import type { XRayPairOverlapLevel } from "@/shared/contracts/enums.contract";
import type { XRayHoldingInput } from "@/shared/contracts/xray.contract";

const BPS_SCALE = 10_000n;
const HIGH_OVERLAP_THRESHOLD_BPS = 1500;
const MEDIUM_OVERLAP_THRESHOLD_BPS = 500;

const CORPORATE_SUFFIX_TOKENS = new Set([
  "inc",
  "corp",
  "corporation",
  "plc",
  "ltd",
  "limited",
  "sa",
  "nv",
  "ag",
  "co",
  "company",
]);

const SHARE_CLASS_REGEX = /\b(?:class|cl)\s+[a-z]\b/g;
const DOTTED_SUFFIX_REGEX = /\b(?:s\.\s*a\.?|n\.\s*v\.?)\b/g;
const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const NON_ALNUM_REGEX = /[^a-z0-9\s]/g;

export interface WeightedTarget {
  readonly id: string;
  readonly rawWeight: bigint;
}

export function normalizeHoldingCanonicalKey(
  holding: XRayHoldingInput,
): string {
  if (holding.symbol !== null) {
    const trimmedSymbol = holding.symbol.trim().toUpperCase();
    if (trimmedSymbol.length > 0) {
      return trimmedSymbol;
    }
  }

  const folded = holding.name
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(DOTTED_SUFFIX_REGEX, " ")
    .replace(NON_ALNUM_REGEX, " ")
    .replace(SHARE_CLASS_REGEX, " ");

  const tokens = folded
    .split(/\s+/)
    .filter((token) => token.length > 0 && !CORPORATE_SUFFIX_TOKENS.has(token));

  if (tokens.length === 0) {
    return holding.name.trim().toLowerCase();
  }
  return tokens.join(" ");
}

export function computeRatioBps(
  numerator: bigint,
  denominator: bigint,
): number {
  if (denominator <= 0n || numerator <= 0n) {
    return 0;
  }
  const rounded = (numerator * BPS_SCALE + denominator / 2n) / denominator;
  if (rounded >= BPS_SCALE) {
    return 10_000;
  }
  return Number(rounded);
}

export function distributeWeightsBpsExact(
  targets: readonly WeightedTarget[],
): Map<string, number> {
  const result = new Map<string, number>();
  if (targets.length === 0) {
    return result;
  }

  let totalWeight = 0n;
  for (const target of targets) {
    totalWeight += target.rawWeight;
  }
  if (totalWeight <= 0n) {
    for (const target of targets) {
      result.set(target.id, 0);
    }
    return result;
  }

  const entries = targets.map((target) => {
    const scaled = target.rawWeight * BPS_SCALE;
    const floorBps = Number(scaled / totalWeight);
    const remainder = scaled % totalWeight;
    return { id: target.id, floorBps, remainder };
  });

  let remainingBps =
    10_000 - entries.reduce((sum, entry) => sum + entry.floorBps, 0);

  const byRemainder = [...entries].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    return a.id.localeCompare(b.id);
  });

  for (const entry of byRemainder) {
    const extra = remainingBps > 0 ? 1 : 0;
    if (extra > 0) {
      remainingBps -= 1;
    }
    result.set(entry.id, entry.floorBps + extra);
  }

  return result;
}

export function classifyPairOverlapLevel(
  minOverlapBps: number,
): XRayPairOverlapLevel {
  if (minOverlapBps >= HIGH_OVERLAP_THRESHOLD_BPS) {
    return "high";
  }
  if (minOverlapBps >= MEDIUM_OVERLAP_THRESHOLD_BPS) {
    return "medium";
  }
  return "low";
}
