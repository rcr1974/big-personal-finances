import type {
  SaveManualXRayCompositionInput,
  SaveManualXRayHoldingInput,
  XRayAssetAllocationDto,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";
import {
  XRayHoldingMatcher,
  type XRayHoldingMatchIndex,
} from "@/shared/formatters/xray-holding-matcher";
import {
  hasAnyNonEmptyAllocation,
  MAX_WEIGHT_BPS,
  parseNonNegativeBps,
  parsePositiveHoldingBps,
  XRAY_GICS_SECTORS,
} from "./xray-editor.helpers";
import type {
  DraftAssetAllocation,
  DraftHoldingRow,
  DraftSectorWeights,
  XRayEditorDraft,
  XRayEditorMetrics,
  XRayValidationResult,
} from "./xray-editor.types";

export function computeDraftMetrics(draft: XRayEditorDraft): XRayEditorMetrics {
  let totalHoldingsWeightBps = 0;
  let yahooCount = 0;
  let manualCount = 0;

  for (const row of draft.rows) {
    totalHoldingsWeightBps += parsePositiveHoldingBps(row.weightText) ?? 0;
    if (row.source === "yahoo") {
      yahooCount += 1;
    } else {
      manualCount += 1;
    }
  }

  const allocationTotalBps =
    (parseNonNegativeBps(draft.allocation.stockText) ?? 0) +
    (parseNonNegativeBps(draft.allocation.bondText) ?? 0) +
    (parseNonNegativeBps(draft.allocation.cashText) ?? 0) +
    (parseNonNegativeBps(draft.allocation.otherText) ?? 0);

  let sectorsTotalBps = 0;
  for (const sector of XRAY_GICS_SECTORS) {
    sectorsTotalBps += parseNonNegativeBps(draft.sectors[sector]) ?? 0;
  }

  return {
    totalHoldingsWeightBps,
    yahooCount,
    manualCount,
    allocationTotalBps,
    sectorsTotalBps,
    hasHoldingsOverflow: totalHoldingsWeightBps > MAX_WEIGHT_BPS,
    hasAllocationOverflow: allocationTotalBps > MAX_WEIGHT_BPS,
    hasSectorsOverflow: sectorsTotalBps > MAX_WEIGHT_BPS,
  };
}

function validateSingleHoldingRow(
  row: DraftHoldingRow,
  seenKeys: Set<string>,
  matchIndex: XRayHoldingMatchIndex,
):
  | { readonly ok: true; readonly holding: SaveManualXRayHoldingInput }
  | { readonly ok: false; readonly message: string } {
  const trimmedName = row.name.trim();
  const trimmedSymbol = row.symbol.trim().toUpperCase();
  const weightBps = parsePositiveHoldingBps(row.weightText);

  if (trimmedName.length === 0) {
    return { ok: false, message: "Indica el nombre de la posición." };
  }
  if (trimmedSymbol.length > 24 || /\s/.test(trimmedSymbol)) {
    return {
      ok: false,
      message: "Ticker no válido (máx. 24 caracteres sin espacios).",
    };
  }
  if (weightBps === null) {
    return { ok: false, message: "Peso entre 0,01% y 100,00%." };
  }

  const key = XRayHoldingMatcher.resolveCanonicalKey(
    { symbol: trimmedSymbol.length > 0 ? trimmedSymbol : null, name: trimmedName },
    matchIndex,
  );
  if (seenKeys.has(key)) {
    return { ok: false, message: "Posición duplicada en la composición." };
  }
  seenKeys.add(key);

  return {
    ok: true,
    holding: {
      symbol: trimmedSymbol.length > 0 ? trimmedSymbol : null,
      name: trimmedName,
      weightBps,
      source: row.source,
      yahooWeightBps:
        row.source === "manual_override" ? row.yahooWeightBps : null,
    },
  };
}

function validateHoldingsRows(rows: readonly DraftHoldingRow[]):
  | { readonly ok: true; readonly holdings: SaveManualXRayHoldingInput[] }
  | {
      readonly ok: false;
      readonly errorMessage: string;
      readonly rowErrors: Readonly<Record<string, string>>;
    } {
  const rowErrors: Record<string, string> = {};
  const holdings: SaveManualXRayHoldingInput[] = [];
  const matchIndex = XRayHoldingMatcher.buildIndex(rows);
  const seenKeys = new Set<string>();
  let totalWeightBps = 0;

  for (const row of rows) {
    const result = validateSingleHoldingRow(row, seenKeys, matchIndex);
    if (!result.ok) {
      rowErrors[row.localId] = result.message;
      continue;
    }
    totalWeightBps += result.holding.weightBps;
    holdings.push(result.holding);
  }

  if (Object.keys(rowErrors).length > 0) {
    return {
      ok: false,
      errorMessage: "Revisa las posiciones marcadas antes de guardar.",
      rowErrors,
    };
  }

  if (totalWeightBps > MAX_WEIGHT_BPS) {
    return {
      ok: false,
      errorMessage:
        "La suma de pesos de las posiciones no puede superar el 100,00%.",
      rowErrors: {},
    };
  }

  return { ok: true, holdings };
}

function validateAllocationDraft(allocation: DraftAssetAllocation):
  | { readonly ok: true; readonly value: XRayAssetAllocationDto | null }
  | { readonly ok: false; readonly errorMessage: string } {
  if (!hasAnyNonEmptyAllocation(allocation)) {
    return { ok: true, value: null };
  }

  const rawValues = [
    allocation.stockText,
    allocation.bondText,
    allocation.cashText,
    allocation.otherText,
  ];
  const parsed = rawValues.map((raw) => {
    if (raw.trim().length === 0) {
      return null;
    }
    const bps = parseNonNegativeBps(raw);
    return bps === null ? Number.NaN : bps;
  });

  if (parsed.some((value) => Number.isNaN(value))) {
    return {
      ok: false,
      errorMessage:
        "Introduce porcentajes válidos (0,00% a 100,00%) en el reparto de activos.",
    };
  }

  const [stockBps, bondBps, cashBps, otherBps] = parsed as [
    number | null,
    number | null,
    number | null,
    number | null,
  ];
  const sum =
    (stockBps ?? 0) + (bondBps ?? 0) + (cashBps ?? 0) + (otherBps ?? 0);
  if (sum > MAX_WEIGHT_BPS) {
    return {
      ok: false,
      errorMessage:
        "La suma del reparto por clase de activo no puede superar el 100,00%.",
    };
  }

  return { ok: true, value: { stockBps, bondBps, cashBps, otherBps } };
}

function validateSectorsDraft(sectors: DraftSectorWeights):
  | { readonly ok: true; readonly value: XRaySectorWeight[] }
  | { readonly ok: false; readonly errorMessage: string } {
  const result: XRaySectorWeight[] = [];
  let sum = 0;

  for (const sector of XRAY_GICS_SECTORS) {
    const raw = sectors[sector].trim();
    if (raw.length === 0) {
      continue;
    }
    const bps = parseNonNegativeBps(raw);
    if (bps === null) {
      return {
        ok: false,
        errorMessage:
          "Introduce porcentajes válidos (0,00% a 100,00%) en los pesos por sector.",
      };
    }
    if (bps === 0) {
      continue;
    }
    sum += bps;
    result.push({ sector, weightBps: bps });
  }

  if (sum > MAX_WEIGHT_BPS) {
    return {
      ok: false,
      errorMessage:
        "La suma de pesos por sector no puede superar el 100,00%.",
    };
  }

  return { ok: true, value: result };
}

export function validateAndBuildSavePayload(
  draft: XRayEditorDraft,
): XRayValidationResult {
  const holdingsResult = validateHoldingsRows(draft.rows);
  if (!holdingsResult.ok) {
    return {
      ok: false,
      errorMessage: holdingsResult.errorMessage,
      rowErrors: holdingsResult.rowErrors,
      targetTab: "holdings",
    };
  }

  const allocationResult = validateAllocationDraft(draft.allocation);
  if (!allocationResult.ok) {
    return {
      ok: false,
      errorMessage: allocationResult.errorMessage,
      rowErrors: {},
      targetTab: "sectors",
    };
  }

  const sectorsResult = validateSectorsDraft(draft.sectors);
  if (!sectorsResult.ok) {
    return {
      ok: false,
      errorMessage: sectorsResult.errorMessage,
      rowErrors: {},
      targetTab: "sectors",
    };
  }

  const payload: SaveManualXRayCompositionInput = {
    topHoldings: holdingsResult.holdings,
    assetAllocation: allocationResult.value,
    assetAllocationSource:
      allocationResult.value === null ? "manual" : draft.assetAllocationSource,
    sectorWeights: sectorsResult.value,
    sectorWeightsSource:
      sectorsResult.value.length === 0 ? "manual" : draft.sectorWeightsSource,
    valuation: draft.valuation,
    fetchedAt: draft.fetchedAt,
  };

  return { ok: true, payload };
}
