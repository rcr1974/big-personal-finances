import type { XRayHoldingInput } from "@/shared/contracts/xray.contract";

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
const DOTTED_SUFFIX_REGEX = /\b(?:s\.\s*a\.?|n\.\s*v\.?|a\s*\/\s*s)\b/g;
const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const NON_ALNUM_REGEX = /[^a-z0-9\s]/g;

export type MatchableXRayHolding = Pick<XRayHoldingInput, "symbol" | "name">;

export interface XRayHoldingMatchIndex {
  readonly unambiguousSymbolByNameKey: ReadonlyMap<string, string>;
}

export function normalizeHoldingSymbol(
  symbol: string | null | undefined,
): string | null {
  if (symbol === null || symbol === undefined) {
    return null;
  }
  const trimmed = symbol.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeHoldingNameKey(name: string): string {
  const folded = name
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
    return name.trim().toLowerCase();
  }
  return tokens.join(" ");
}

export class XRayHoldingMatcher {
  static buildIndex(
    holdings: readonly MatchableXRayHolding[],
  ): XRayHoldingMatchIndex {
    const symbolsByNameKey = new Map<string, Set<string>>();

    for (const holding of holdings) {
      const symbolKey = normalizeHoldingSymbol(holding.symbol);
      if (symbolKey === null) {
        continue;
      }
      const nameKey = normalizeHoldingNameKey(holding.name);
      if (nameKey.length === 0) {
        continue;
      }

      let symbolSet = symbolsByNameKey.get(nameKey);
      if (symbolSet === undefined) {
        symbolSet = new Set<string>();
        symbolsByNameKey.set(nameKey, symbolSet);
      }
      symbolSet.add(symbolKey);
    }

    const unambiguousSymbolByNameKey = new Map<string, string>();
    for (const [nameKey, symbolSet] of symbolsByNameKey.entries()) {
      if (symbolSet.size === 1) {
        const [onlySymbol] = symbolSet;
        if (onlySymbol !== undefined) {
          unambiguousSymbolByNameKey.set(nameKey, onlySymbol);
        }
      }
    }

    return { unambiguousSymbolByNameKey };
  }

  static resolveCanonicalKey(
    holding: MatchableXRayHolding,
    index?: XRayHoldingMatchIndex,
  ): string {
    const symbolKey = normalizeHoldingSymbol(holding.symbol);
    if (symbolKey !== null) {
      return symbolKey;
    }

    const nameKey = normalizeHoldingNameKey(holding.name);
    if (index !== undefined) {
      const matchedSymbol = index.unambiguousSymbolByNameKey.get(nameKey);
      if (matchedSymbol !== undefined) {
        return matchedSymbol;
      }
    }

    return nameKey;
  }

  static findDuplicateCanonicalKeys(
    holdings: readonly MatchableXRayHolding[],
  ): string[] {
    const index = XRayHoldingMatcher.buildIndex(holdings);
    const seen = new Set<string>();
    const duplicates = new Set<string>();

    for (const holding of holdings) {
      const key = XRayHoldingMatcher.resolveCanonicalKey(holding, index);
      if (seen.has(key)) {
        duplicates.add(key);
      } else {
        seen.add(key);
      }
    }

    return Array.from(duplicates);
  }
}
