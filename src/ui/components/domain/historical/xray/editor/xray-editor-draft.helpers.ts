import type { XRaySector } from "@/shared/contracts/enums.contract";
import type { KnownXRayHoldingDto } from "@/shared/contracts/xray.contract";
import {
  createEmptySectorDraft,
  formatBpsForEditor,
  parsePositiveHoldingBps,
} from "./xray-editor.helpers";
import type {
  DraftAssetAllocationKey,
  DraftHoldingRow,
  XRayEditorDraft,
} from "./xray-editor.types";

export type EditableHoldingField = "name" | "symbol" | "weightText";

export function omitRowError(
  prev: Readonly<Record<string, string>>,
  localId: string,
): Readonly<Record<string, string>> {
  if (!(localId in prev)) {
    return prev;
  }
  const next = { ...prev };
  delete next[localId];
  return next;
}

export function updateRowOnEdit(
  row: DraftHoldingRow,
  field: EditableHoldingField,
  value: string,
): DraftHoldingRow {
  const nextValue = field === "symbol" ? value.toUpperCase() : value;
  if (row.source === "yahoo") {
    const yahooBps =
      row.yahooWeightBps ?? parsePositiveHoldingBps(row.weightText);
    return {
      ...row,
      [field]: nextValue,
      source: "manual_override",
      yahooWeightBps: yahooBps,
    };
  }
  return { ...row, [field]: nextValue };
}

export function updateDraftRowField(
  draft: XRayEditorDraft,
  localId: string,
  field: EditableHoldingField,
  value: string,
): XRayEditorDraft {
  return {
    ...draft,
    rows: draft.rows.map((row) =>
      row.localId === localId ? updateRowOnEdit(row, field, value) : row,
    ),
  };
}

export function selectKnownHoldingInDraft(
  draft: XRayEditorDraft,
  localId: string,
  holding: KnownXRayHoldingDto,
): XRayEditorDraft {
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      if (row.localId !== localId) {
        return row;
      }
      const edited = updateRowOnEdit(row, "name", holding.name);
      return holding.symbol !== null
        ? { ...edited, symbol: holding.symbol.toUpperCase() }
        : edited;
    }),
  };
}

export function restoreDraftRowToYahoo(
  draft: XRayEditorDraft,
  localId: string,
): XRayEditorDraft {
  return {
    ...draft,
    rows: draft.rows.map((row) =>
      row.localId === localId && row.yahooWeightBps !== null
        ? {
            ...row,
            name: row.originalYahooName ?? row.name,
            symbol: row.originalYahooSymbol ?? row.symbol,
            weightText: formatBpsForEditor(row.yahooWeightBps),
            source: "yahoo",
          }
        : row,
    ),
  };
}

export function removeDraftRow(
  draft: XRayEditorDraft,
  localId: string,
): XRayEditorDraft {
  return {
    ...draft,
    rows: draft.rows.filter((row) => row.localId !== localId),
  };
}

export function updateDraftAllocationField(
  draft: XRayEditorDraft,
  key: DraftAssetAllocationKey,
  value: string,
): XRayEditorDraft {
  return {
    ...draft,
    allocation: { ...draft.allocation, [key]: value },
    assetAllocationSource: "manual",
  };
}

export function updateDraftSectorField(
  draft: XRayEditorDraft,
  sector: XRaySector,
  value: string,
): XRayEditorDraft {
  return {
    ...draft,
    sectors: { ...draft.sectors, [sector]: value },
    sectorWeightsSource: "manual",
  };
}

export function clearDraftSectors(draft: XRayEditorDraft): XRayEditorDraft {
  return {
    ...draft,
    sectors: createEmptySectorDraft(),
    sectorWeightsSource: "manual",
  };
}
