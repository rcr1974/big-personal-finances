import type { Dispatch, SetStateAction } from "react";
import type { XRaySector } from "@/shared/contracts/enums.contract";
import {
  type KnownXRayHoldingDto,
  MAX_XRAY_HOLDINGS,
  type SaveManualXRayCompositionInput,
} from "@/shared/contracts/xray.contract";
import type { ParsedXRayHoldingPasteItem } from "@/shared/formatters/xray-holdings-paste";
import type { EditableHoldingField } from "@/ui/components/domain/historical/xray/editor/useXRayCompositionEditor";
import {
  buildSingleHolding100Row,
  createEmptySectorDraft,
  createRowLocalId,
  formatBpsForEditor,
  mergePastedHoldingsIntoDraft,
  normalizeEditorHoldingKey,
  parsePositiveHoldingBps,
} from "@/ui/components/domain/historical/xray/editor/xray-editor.helpers";
import type {
  DraftAssetAllocationKey,
  DraftHoldingRow,
  XRayEditorDraft,
} from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { validateAndBuildSavePayload } from "@/ui/components/domain/historical/xray/editor/xray-editor-validation.helpers";

export interface DrawerPanelsState {
  readonly sectionOpen: boolean;
  readonly quickPasteOpen: boolean;
  readonly sectorsOpen: boolean;
}

export const INITIAL_DRAWER_PANELS: DrawerPanelsState = {
  sectionOpen: false,
  quickPasteOpen: false,
  sectorsOpen: false,
};

export interface DrawerFeedbackState {
  readonly previewError: string | null;
  readonly previewNote: string | null;
  readonly validationError: string | null;
  readonly rowErrors: Readonly<Record<string, string>>;
}

export const INITIAL_DRAWER_FEEDBACK: DrawerFeedbackState = {
  previewError: null,
  previewNote: null,
  validationError: null,
  rowErrors: {},
};

export type DrawerXRaySubmitValidation =
  | {
      readonly ok: true;
      readonly payload: SaveManualXRayCompositionInput | undefined;
    }
  | { readonly ok: false };

export interface InlineHoldingInputState {
  readonly name: string;
  readonly symbol: string;
  readonly weight: string;
  readonly error: string | null;
}

export const INITIAL_INLINE_HOLDING: InlineHoldingInputState = {
  name: "",
  symbol: "",
  weight: "",
  error: null,
};

function updateRowOnEdit(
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

export function buildInlineRowCandidate(
  rows: readonly DraftHoldingRow[],
  input: InlineHoldingInputState,
):
  | { readonly ok: true; readonly row: DraftHoldingRow }
  | { readonly ok: false; readonly error: string } {
  if (rows.length >= MAX_XRAY_HOLDINGS) {
    return { ok: false, error: `Máximo ${MAX_XRAY_HOLDINGS} posiciones.` };
  }
  const cleanName = input.name.trim();
  const cleanSymbol = input.symbol.trim().toUpperCase();
  if (cleanName.length === 0) {
    return { ok: false, error: "Indica el nombre de la posición." };
  }
  if (cleanSymbol.length > 24 || /\s/.test(cleanSymbol)) {
    return {
      ok: false,
      error: "Ticker no válido (máx. 24 caracteres sin espacios).",
    };
  }
  const weightBps = parsePositiveHoldingBps(input.weight);
  if (weightBps === null) {
    return { ok: false, error: "Indica un peso entre 0,01% y 100,00%." };
  }
  const key = normalizeEditorHoldingKey(cleanSymbol, cleanName);
  const exists = rows.some(
    (item) => normalizeEditorHoldingKey(item.symbol, item.name) === key,
  );
  if (exists) {
    return { ok: false, error: "Esta posición ya está en la lista." };
  }
  return {
    ok: true,
    row: {
      localId: createRowLocalId(),
      name: cleanName,
      symbol: cleanSymbol,
      weightText: formatBpsForEditor(weightBps),
      source: "manual",
      yahooWeightBps: null,
      originalYahooName: null,
      originalYahooSymbol: null,
    },
  };
}

export interface DrawerXRayMutatorDeps {
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setRowErrors: Dispatch<
    SetStateAction<Readonly<Record<string, string>>>
  >;
  readonly markDirty: () => void;
}

export function createDrawerXRayMutators(deps: DrawerXRayMutatorDeps) {
  return {
    updateRowField(
      localId: string,
      field: EditableHoldingField,
      value: string,
    ): void {
      deps.markDirty();
      deps.setRowErrors((prev) => {
        if (!(localId in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[localId];
        return next;
      });
      deps.setDraft((prev) => ({
        ...prev,
        rows: prev.rows.map((row) =>
          row.localId === localId ? updateRowOnEdit(row, field, value) : row,
        ),
      }));
    },
    restoreRowToYahoo(localId: string): void {
      deps.markDirty();
      deps.setDraft((prev) => ({
        ...prev,
        rows: prev.rows.map((row) =>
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
      }));
    },
    removeRow(localId: string): void {
      deps.markDirty();
      deps.setDraft((prev) => ({
        ...prev,
        rows: prev.rows.filter((row) => row.localId !== localId),
      }));
    },
    updateAllocationField(key: DraftAssetAllocationKey, value: string): void {
      deps.markDirty();
      deps.setDraft((prev) => ({
        ...prev,
        allocation: { ...prev.allocation, [key]: value },
        assetAllocationSource: "manual",
      }));
    },
    updateSectorField(sector: XRaySector, value: string): void {
      deps.markDirty();
      deps.setDraft((prev) => ({
        ...prev,
        sectors: { ...prev.sectors, [sector]: value },
        sectorWeightsSource: "manual",
      }));
    },
    clearSectors(): void {
      deps.markDirty();
      deps.setDraft((prev) => ({
        ...prev,
        sectors: createEmptySectorDraft(),
        sectorWeightsSource: "manual",
      }));
    },
  };
}

export interface DrawerXRayBulkDeps {
  readonly draft: XRayEditorDraft;
  readonly isDirty: boolean;
  readonly inlineInput: InlineHoldingInputState;
  readonly vehicleName: string;
  readonly yahooTicker: string;
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setPanels: Dispatch<SetStateAction<DrawerPanelsState>>;
  readonly setFeedback: Dispatch<SetStateAction<DrawerFeedbackState>>;
  readonly setInlineInput: Dispatch<SetStateAction<InlineHoldingInputState>>;
  readonly markDirty: () => void;
}

export function createDrawerXRayBulkActions(deps: DrawerXRayBulkDeps) {
  return {
    toggleSection: () =>
      deps.setPanels((prev) => ({ ...prev, sectionOpen: !prev.sectionOpen })),
    toggleQuickPaste: () =>
      deps.setPanels((prev) => ({
        ...prev,
        quickPasteOpen: !prev.quickPasteOpen,
      })),
    closeQuickPaste: () =>
      deps.setPanels((prev) => ({ ...prev, quickPasteOpen: false })),
    toggleSectors: () =>
      deps.setPanels((prev) => ({ ...prev, sectorsOpen: !prev.sectorsOpen })),
    updateInlineInput: (patch: Partial<InlineHoldingInputState>) =>
      deps.setInlineInput((prev) => ({ ...prev, ...patch, error: null })),
    selectInlineKnown: (holding: KnownXRayHoldingDto) =>
      deps.setInlineInput((prev) => ({
        ...prev,
        name: holding.name,
        symbol:
          holding.symbol !== null ? holding.symbol.toUpperCase() : prev.symbol,
        error: null,
      })),
    handleAddInlineRow(): void {
      const result = buildInlineRowCandidate(deps.draft.rows, deps.inlineInput);
      if (!result.ok) {
        deps.setInlineInput((prev) => ({ ...prev, error: result.error }));
        return;
      }
      deps.markDirty();
      deps.setDraft((prev) => ({ ...prev, rows: [...prev.rows, result.row] }));
      deps.setInlineInput(INITIAL_INLINE_HOLDING);
    },
    handleApplyQuickPaste(items: readonly ParsedXRayHoldingPasteItem[]): void {
      deps.markDirty();
      deps.setFeedback((prev) => ({ ...prev, rowErrors: {} }));
      deps.setDraft((prev) => ({
        ...prev,
        rows: mergePastedHoldingsIntoDraft(prev.rows, items),
      }));
      deps.setPanels((prev) => ({ ...prev, quickPasteOpen: false }));
    },
    handleApplySingleAsset100(): void {
      if (deps.vehicleName.trim().length === 0) {
        return;
      }
      deps.markDirty();
      deps.setFeedback((prev) => ({ ...prev, rowErrors: {} }));
      deps.setDraft((prev) => ({
        ...prev,
        rows: [
          buildSingleHolding100Row(
            deps.vehicleName,
            deps.yahooTicker.trim().length > 0 ? deps.yahooTicker : null,
          ),
        ],
      }));
    },
    validateForSubmit(): DrawerXRaySubmitValidation {
      if (!deps.isDirty) {
        return { ok: true, payload: undefined };
      }
      const validation = validateAndBuildSavePayload(deps.draft);
      if (!validation.ok) {
        deps.setFeedback((prev) => ({
          ...prev,
          validationError: validation.errorMessage,
          rowErrors: validation.rowErrors,
        }));
        deps.setPanels((prev) => ({
          ...prev,
          sectionOpen: true,
          sectorsOpen:
            validation.targetTab === "sectors" ? true : prev.sectorsOpen,
        }));
        return { ok: false };
      }
      return { ok: true, payload: validation.payload };
    },
  };
}
