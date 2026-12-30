import {
  type XRaySector,
  XRaySectorSchema,
} from "@/shared/contracts/enums.contract";
import {
  type InstrumentXRaySnapshotDto,
  type KnownXRayHoldingDto,
  MAX_XRAY_HOLDINGS,
  type PreviewYahooXRayResponseDto,
} from "@/shared/contracts/xray.contract";
import {
  formatBpsToInput,
  parsePercentInputToBps,
} from "@/shared/formatters/percent";
import type { ParsedXRayHoldingPasteItem } from "@/shared/formatters/xray-holdings-paste";
import type {
  DraftAssetAllocation,
  DraftHoldingRow,
  DraftSectorWeights,
  XRayEditorDraft,
} from "./xray-editor.types";

export const MAX_WEIGHT_BPS = 10_000;
const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const CORPORATE_SUFFIX_REGEX =
  /\b(inc|corp|corporation|plc|ltd|limited|sa|nv|ag|co|company|holdings|holding|class\s+[a-z])\b/gi;
const NON_ALNUM_REGEX = /[^a-z0-9]+/g;

export const XRAY_GICS_SECTORS: readonly XRaySector[] = XRaySectorSchema.options;

let rowCounter = 0;

export function createRowLocalId(): string {
  rowCounter += 1;
  return `xray-row-${rowCounter}`;
}

export function formatBpsForEditor(bps: number | null): string {
  if (bps === null) {
    return "";
  }
  return formatBpsToInput(bps, { showSign: false });
}

export function parseNonNegativeBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = parsePercentInputToBps(trimmed);
  if (parsed === null || parsed < 0 || parsed > MAX_WEIGHT_BPS) {
    return null;
  }
  return parsed;
}

export function parsePositiveHoldingBps(raw: string): number | null {
  const parsed = parseNonNegativeBps(raw);
  if (parsed === null || parsed < 1) {
    return null;
  }
  return parsed;
}

export function createEmptySectorDraft(): DraftSectorWeights {
  const entries = XRAY_GICS_SECTORS.map((sector) => [sector, ""] as const);
  return Object.fromEntries(entries) as DraftSectorWeights;
}

export function createEmptyHoldingRow(): DraftHoldingRow {
  return {
    localId: createRowLocalId(),
    name: "",
    symbol: "",
    weightText: "",
    source: "manual",
    yahooWeightBps: null,
    originalYahooName: null,
    originalYahooSymbol: null,
  };
}

export function buildSingleHolding100Row(
  instrumentName: string,
  yahooTicker: string | null,
): DraftHoldingRow {
  return {
    localId: createRowLocalId(),
    name: instrumentName.trim(),
    symbol: yahooTicker?.trim().toUpperCase() ?? "",
    weightText: formatBpsForEditor(MAX_WEIGHT_BPS),
    source: "manual",
    yahooWeightBps: null,
    originalYahooName: null,
    originalYahooSymbol: null,
  };
}

export function buildInitialEditorDraft(
  snapshot: InstrumentXRaySnapshotDto | null,
): XRayEditorDraft {
  const emptySectors = createEmptySectorDraft();
  if (snapshot === null) {
    return {
      rows: [],
      allocation: { stockText: "", bondText: "", cashText: "", otherText: "" },
      assetAllocationSource: "manual",
      sectors: emptySectors,
      sectorWeightsSource: "manual",
      valuation: null,
      fetchedAt: null,
      coverageStatus: "unavailable",
    };
  }

  const rows: DraftHoldingRow[] = snapshot.topHoldings.map((holding) => ({
    localId: createRowLocalId(),
    name: holding.name,
    symbol: holding.symbol ?? "",
    weightText: formatBpsForEditor(holding.weightBps),
    source: holding.source,
    yahooWeightBps:
      holding.source === "yahoo" ? holding.weightBps : holding.yahooWeightBps,
    originalYahooName: holding.source === "yahoo" ? holding.name : null,
    originalYahooSymbol:
      holding.source === "yahoo" ? (holding.symbol ?? "") : null,
  }));

  const sectorsMutable: Record<XRaySector, string> = { ...emptySectors };
  for (const item of snapshot.sectorWeights) {
    sectorsMutable[item.sector] = formatBpsForEditor(item.weightBps);
  }

  return {
    rows,
    allocation: {
      stockText: formatBpsForEditor(snapshot.assetAllocation.stockBps),
      bondText: formatBpsForEditor(snapshot.assetAllocation.bondBps),
      cashText: formatBpsForEditor(snapshot.assetAllocation.cashBps),
      otherText: formatBpsForEditor(snapshot.assetAllocation.otherBps),
    },
    assetAllocationSource: snapshot.assetAllocationSource,
    sectors: sectorsMutable,
    sectorWeightsSource: snapshot.sectorWeightsSource,
    valuation: snapshot.valuation,
    fetchedAt: snapshot.fetchedAt,
    coverageStatus: snapshot.coverageStatus,
  };
}

export function normalizeEditorHoldingKey(
  symbol: string | null | undefined,
  name: string,
): string {
  const cleanSymbol = symbol?.trim().toUpperCase() ?? "";
  if (cleanSymbol.length > 0) {
    return `sym:${cleanSymbol}`;
  }
  const normalizedName = name
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(CORPORATE_SUFFIX_REGEX, " ")
    .replace(NON_ALNUM_REGEX, " ")
    .trim();
  return `name:${normalizedName}`;
}

export function filterKnownHoldingsSuggestions(
  knownHoldings: readonly KnownXRayHoldingDto[],
  query: string,
): readonly KnownXRayHoldingDto[] {
  const trimmed = query.trim().toLowerCase();
  if (trimmed.length === 0) {
    return [];
  }
  return knownHoldings
    .filter((item) => {
      const nameMatch = item.name.toLowerCase().includes(trimmed);
      const symbolMatch =
        item.symbol !== null && item.symbol.toLowerCase().includes(trimmed);
      return nameMatch || symbolMatch;
    })
    .slice(0, 6);
}

export function mergePastedHoldingsIntoDraft(
  currentRows: readonly DraftHoldingRow[],
  pastedItems: readonly ParsedXRayHoldingPasteItem[],
): readonly DraftHoldingRow[] {
  const nextRows = [...currentRows];

  for (const item of pastedItems) {
    const pastedKey = normalizeEditorHoldingKey(item.symbol, item.name);
    const existingIndex = nextRows.findIndex(
      (row) => normalizeEditorHoldingKey(row.symbol, row.name) === pastedKey,
    );

    if (existingIndex >= 0) {
      const existing = nextRows[existingIndex]!;
      const preservedYahooBps =
        existing.source === "yahoo"
          ? (existing.yahooWeightBps ??
            parsePositiveHoldingBps(existing.weightText))
          : existing.yahooWeightBps;
      nextRows[existingIndex] = {
        ...existing,
        name: item.name,
        symbol: item.symbol ?? existing.symbol,
        weightText: formatBpsForEditor(item.weightBps),
        source: existing.source === "manual" ? "manual" : "manual_override",
        yahooWeightBps: preservedYahooBps,
      };
      continue;
    }

    if (nextRows.length < MAX_XRAY_HOLDINGS) {
      nextRows.push({
        localId: createRowLocalId(),
        name: item.name,
        symbol: item.symbol ?? "",
        weightText: formatBpsForEditor(item.weightBps),
        source: "manual",
        yahooWeightBps: null,
        originalYahooName: null,
        originalYahooSymbol: null,
      });
    }
  }

  return nextRows;
}

export function hasAnyNonEmptyAllocation(
  allocation: DraftAssetAllocation,
): boolean {
  return (
    allocation.stockText.trim().length > 0 ||
    allocation.bondText.trim().length > 0 ||
    allocation.cashText.trim().length > 0 ||
    allocation.otherText.trim().length > 0
  );
}

function hasAnyNonEmptySector(sectors: DraftSectorWeights): boolean {
  return XRAY_GICS_SECTORS.some((sector) => sectors[sector].trim().length > 0);
}

function mergeHoldingsWithYahooPreview(
  currentRows: readonly DraftHoldingRow[],
  previewHoldings: PreviewYahooXRayResponseDto["topHoldings"],
): readonly DraftHoldingRow[] {
  const yahooByKey = new Map(
    previewHoldings.map((item) => [
      normalizeEditorHoldingKey(item.symbol, item.name),
      item,
    ]),
  );
  const preservedManual: DraftHoldingRow[] = [];
  const matchedKeys = new Set<string>();

  for (const row of currentRows) {
    if (row.source === "yahoo") {
      continue;
    }
    const key = normalizeEditorHoldingKey(row.symbol, row.name);
    const match = yahooByKey.get(key);
    if (match !== undefined) {
      matchedKeys.add(key);
      preservedManual.push({
        ...row,
        source: "manual_override",
        yahooWeightBps: match.weightBps,
        originalYahooName: match.name,
        originalYahooSymbol: match.symbol ?? "",
      });
    } else {
      preservedManual.push({ ...row, source: "manual", yahooWeightBps: null });
    }
  }

  const remaining = Math.max(0, MAX_XRAY_HOLDINGS - preservedManual.length);
  const freshYahoo: DraftHoldingRow[] = previewHoldings
    .filter(
      (item) =>
        !matchedKeys.has(normalizeEditorHoldingKey(item.symbol, item.name)),
    )
    .slice(0, remaining)
    .map((item) => ({
      localId: createRowLocalId(),
      name: item.name,
      symbol: item.symbol ?? "",
      weightText: formatBpsForEditor(item.weightBps),
      source: "yahoo" as const,
      yahooWeightBps: item.weightBps,
      originalYahooName: item.name,
      originalYahooSymbol: item.symbol ?? "",
    }));

  return [...preservedManual, ...freshYahoo].sort((a, b) => {
    const diff =
      (parsePositiveHoldingBps(b.weightText) ?? 0) -
      (parsePositiveHoldingBps(a.weightText) ?? 0);
    return diff !== 0 ? diff : a.name.localeCompare(b.name, "es-ES");
  });
}

export function mergeYahooPreviewIntoDraft(
  draft: XRayEditorDraft,
  preview: PreviewYahooXRayResponseDto,
): XRayEditorDraft {
  const keepManualAllocation =
    draft.assetAllocationSource === "manual" &&
    hasAnyNonEmptyAllocation(draft.allocation);
  const keepManualSectors =
    draft.sectorWeightsSource === "manual" &&
    hasAnyNonEmptySector(draft.sectors);

  const nextSectors: Record<XRaySector, string> = createEmptySectorDraft();
  for (const item of preview.sectorWeights) {
    nextSectors[item.sector] = formatBpsForEditor(item.weightBps);
  }

  return {
    rows: mergeHoldingsWithYahooPreview(draft.rows, preview.topHoldings),
    allocation: keepManualAllocation
      ? draft.allocation
      : {
          stockText: formatBpsForEditor(preview.assetAllocation.stockBps),
          bondText: formatBpsForEditor(preview.assetAllocation.bondBps),
          cashText: formatBpsForEditor(preview.assetAllocation.cashBps),
          otherText: formatBpsForEditor(preview.assetAllocation.otherBps),
        },
    assetAllocationSource: keepManualAllocation ? "manual" : "yahoo",
    sectors: keepManualSectors ? draft.sectors : nextSectors,
    sectorWeightsSource: keepManualSectors ? "manual" : "yahoo",
    valuation: preview.valuation,
    fetchedAt: preview.fetchedAt,
    coverageStatus: preview.coverageStatus,
  };
}
