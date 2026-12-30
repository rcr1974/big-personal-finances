import { type Dispatch, type SetStateAction, useEffect, useMemo, useState } from "react";
import type { XRaySector } from "@/shared/contracts/enums.contract";
import {
  type KnownXRayHoldingDto,
  MAX_XRAY_HOLDINGS,
} from "@/shared/contracts/xray.contract";
import type { ParsedXRayHoldingPasteItem } from "@/shared/formatters/xray-holdings-paste";
import {
  useKnownXRayHoldings,
  usePreviewYahooXRay,
  useRefreshInstrumentXRay,
  useSaveManualXRayComposition,
} from "@/ui/api/enrichment.api";
import {
  buildInitialEditorDraft,
  buildSingleHolding100Row,
  createEmptyHoldingRow,
  createEmptySectorDraft,
  formatBpsForEditor,
  mergePastedHoldingsIntoDraft,
  mergeYahooPreviewIntoDraft,
  parsePositiveHoldingBps,
} from "./xray-editor.helpers";
import type {
  DraftAssetAllocationKey,
  DraftHoldingRow,
  XRayCompositionEditorDrawerProps,
  XRayEditorDraft,
  XRayEditorTab,
} from "./xray-editor.types";
import {
  computeDraftMetrics,
  validateAndBuildSavePayload,
} from "./xray-editor-validation.helpers";

export type EditableHoldingField = "name" | "symbol" | "weightText";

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

interface DraftActionsDeps {
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setRowErrors: Dispatch<SetStateAction<Readonly<Record<string, string>>>>;
  readonly setIsQuickPasteOpen: Dispatch<SetStateAction<boolean>>;
  readonly clearFeedback: () => void;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
}

function createDraftRowActions(deps: DraftActionsDeps) {
  return {
    addRow(): void {
      deps.clearFeedback();
      deps.setDraft((prev) =>
        prev.rows.length >= MAX_XRAY_HOLDINGS
          ? prev
          : { ...prev, rows: [...prev.rows, createEmptyHoldingRow()] },
      );
    },
    updateRowField(localId: string, field: EditableHoldingField, value: string): void {
      deps.clearFeedback();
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
    selectKnownHolding(localId: string, holding: KnownXRayHoldingDto): void {
      deps.clearFeedback();
      deps.setDraft((prev) => ({
        ...prev,
        rows: prev.rows.map((row) => {
          if (row.localId !== localId) {
            return row;
          }
          const edited = updateRowOnEdit(row, "name", holding.name);
          return holding.symbol !== null
            ? { ...edited, symbol: holding.symbol.toUpperCase() }
            : edited;
        }),
      }));
    },
    restoreRowToYahoo(localId: string): void {
      deps.clearFeedback();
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
      deps.clearFeedback();
      deps.setDraft((prev) => ({
        ...prev,
        rows: prev.rows.filter((row) => row.localId !== localId),
      }));
    },
  };
}

function createDraftBulkAndSectorActions(deps: DraftActionsDeps) {
  return {
    applySingleAsset100(): void {
      deps.clearFeedback();
      deps.setRowErrors({});
      deps.setDraft((prev) => ({
        ...prev,
        rows: [buildSingleHolding100Row(deps.instrumentName, deps.yahooTicker)],
      }));
    },
    applyQuickPaste(items: readonly ParsedXRayHoldingPasteItem[]): void {
      deps.clearFeedback();
      deps.setRowErrors({});
      deps.setDraft((prev) => ({
        ...prev,
        rows: mergePastedHoldingsIntoDraft(prev.rows, items),
      }));
      deps.setIsQuickPasteOpen(false);
    },
    updateAllocationField(key: DraftAssetAllocationKey, value: string): void {
      deps.clearFeedback();
      deps.setDraft((prev) => ({
        ...prev,
        allocation: { ...prev.allocation, [key]: value },
        assetAllocationSource: "manual",
      }));
    },
    updateSectorField(sector: XRaySector, value: string): void {
      deps.clearFeedback();
      deps.setDraft((prev) => ({
        ...prev,
        sectors: { ...prev.sectors, [sector]: value },
        sectorWeightsSource: "manual",
      }));
    },
    clearSectors(): void {
      deps.clearFeedback();
      deps.setDraft((prev) => ({
        ...prev,
        sectors: createEmptySectorDraft(),
        sectorWeightsSource: "manual",
      }));
    },
  };
}

interface EditorAsyncDeps {
  readonly props: XRayCompositionEditorDrawerProps;
  readonly draft: XRayEditorDraft;
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setActiveTab: Dispatch<SetStateAction<XRayEditorTab>>;
  readonly setIsResetConfirmOpen: Dispatch<SetStateAction<boolean>>;
  readonly setValidationError: Dispatch<SetStateAction<string | null>>;
  readonly setRowErrors: Dispatch<SetStateAction<Readonly<Record<string, string>>>>;
  readonly setActionError: Dispatch<SetStateAction<string | null>>;
  readonly clearFeedback: () => void;
}

function useXRayEditorAsyncActions(deps: EditorAsyncDeps) {
  const previewYahooMutation = usePreviewYahooXRay();
  const saveMutation = useSaveManualXRayComposition();
  const refreshMutation = useRefreshInstrumentXRay();
  const { scope, targetId, yahooTicker, onSaved, onOpenChange } = deps.props;

  async function handleMergeFromYahoo(): Promise<void> {
    if (yahooTicker === null || yahooTicker.trim().length === 0) {
      return;
    }
    deps.clearFeedback();
    try {
      const preview = await previewYahooMutation.mutateAsync({ yahooTicker });
      deps.setDraft((prev) => mergeYahooPreviewIntoDraft(prev, preview));
    } catch (error) {
      deps.setActionError(
        error instanceof Error ? error.message : "No se pudo consultar Yahoo Finance.",
      );
    }
  }

  async function handleResetToYahoo(): Promise<void> {
    if (yahooTicker === null || yahooTicker.trim().length === 0) {
      return;
    }
    deps.clearFeedback();
    try {
      const updated = await refreshMutation.mutateAsync({
        scope,
        instrumentId: targetId,
        yahooTicker,
        saveYahooTicker: false,
        resetManual: true,
      });
      deps.setIsResetConfirmOpen(false);
      deps.setDraft(buildInitialEditorDraft(updated.snapshot));
      onSaved?.(updated);
    } catch (error) {
      deps.setIsResetConfirmOpen(false);
      deps.setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo restablecer la composición desde Yahoo.",
      );
    }
  }

  async function handleSave(): Promise<void> {
    deps.clearFeedback();
    const validation = validateAndBuildSavePayload(deps.draft);
    if (!validation.ok) {
      deps.setValidationError(validation.errorMessage);
      deps.setRowErrors(validation.rowErrors);
      deps.setActiveTab(validation.targetTab);
      return;
    }
    try {
      const saved = await saveMutation.mutateAsync({
        scope,
        targetId,
        input: validation.payload,
      });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      deps.setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la composición X-Ray.",
      );
    }
  }

  return {
    isMergingYahoo: previewYahooMutation.isPending,
    isResettingYahoo: refreshMutation.isPending,
    isSaving: saveMutation.isPending,
    handleMergeFromYahoo,
    handleResetToYahoo,
    handleSave,
  };
}

export function useXRayCompositionEditor(
  props: XRayCompositionEditorDrawerProps,
) {
  const { open, instrumentName, yahooTicker, snapshot, initialTab = "holdings" } =
    props;

  const [activeTab, setActiveTab] = useState<XRayEditorTab>(initialTab);
  const [draft, setDraft] = useState<XRayEditorDraft>(() =>
    buildInitialEditorDraft(snapshot),
  );
  const [isQuickPasteOpen, setIsQuickPasteOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const knownHoldingsQuery = useKnownXRayHoldings({ enabled: open });

  useEffect(() => {
    if (!open) {
      return;
    }
    setActiveTab(initialTab);
    setDraft(buildInitialEditorDraft(snapshot));
    setIsQuickPasteOpen(false);
    setIsResetConfirmOpen(false);
    setValidationError(null);
    setRowErrors({});
    setActionError(null);
  }, [open, snapshot, initialTab]);

  const metrics = useMemo(() => computeDraftMetrics(draft), [draft]);
  const knownHoldings = knownHoldingsQuery.data?.items ?? [];

  function clearFeedback(): void {
    setValidationError(null);
    setActionError(null);
  }

  const draftActionDeps: DraftActionsDeps = {
    setDraft,
    setRowErrors,
    setIsQuickPasteOpen,
    clearFeedback,
    instrumentName,
    yahooTicker,
  };
  const rowActions = createDraftRowActions(draftActionDeps);
  const bulkAndSectorActions = createDraftBulkAndSectorActions(draftActionDeps);
  const asyncActions = useXRayEditorAsyncActions({
    props,
    draft,
    setDraft,
    setActiveTab,
    setIsResetConfirmOpen,
    setValidationError,
    setRowErrors,
    setActionError,
    clearFeedback,
  });

  return {
    activeTab,
    setActiveTab,
    draft,
    metrics,
    knownHoldings,
    isQuickPasteOpen,
    setIsQuickPasteOpen,
    isResetConfirmOpen,
    setIsResetConfirmOpen,
    validationError,
    rowErrors,
    actionError,
    ...rowActions,
    ...bulkAndSectorActions,
    ...asyncActions,
  };
}
