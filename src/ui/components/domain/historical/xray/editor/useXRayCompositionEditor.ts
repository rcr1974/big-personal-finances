import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  mergePastedHoldingsIntoDraft,
  mergeYahooPreviewIntoDraft,
} from "./xray-editor.helpers";
import type {
  DraftAssetAllocationKey,
  XRayCompositionEditorDrawerProps,
  XRayEditorDraft,
  XRayEditorTab,
} from "./xray-editor.types";
import {
  clearDraftSectors,
  type EditableHoldingField,
  omitRowError,
  removeDraftRow,
  restoreDraftRowToYahoo,
  selectKnownHoldingInDraft,
  updateDraftAllocationField,
  updateDraftRowField,
  updateDraftSectorField,
} from "./xray-editor-draft.helpers";
import {
  computeDraftMetrics,
  validateAndBuildSavePayload,
} from "./xray-editor-validation.helpers";

export type { EditableHoldingField };

interface DraftActionsDeps {
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setRowErrors: Dispatch<
    SetStateAction<Readonly<Record<string, string>>>
  >;
  readonly setIsQuickPasteOpen: Dispatch<SetStateAction<boolean>>;
  readonly markDirtyAndClearFeedback: () => void;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
}

function createDraftRowActions(deps: DraftActionsDeps) {
  return {
    addRow(): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) =>
        prev.rows.length >= MAX_XRAY_HOLDINGS
          ? prev
          : { ...prev, rows: [...prev.rows, createEmptyHoldingRow()] },
      );
    },
    updateRowField(
      localId: string,
      field: EditableHoldingField,
      value: string,
    ): void {
      deps.markDirtyAndClearFeedback();
      deps.setRowErrors((prev) => omitRowError(prev, localId));
      deps.setDraft((prev) => updateDraftRowField(prev, localId, field, value));
    },
    selectKnownHolding(localId: string, holding: KnownXRayHoldingDto): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) => selectKnownHoldingInDraft(prev, localId, holding));
    },
    restoreRowToYahoo(localId: string): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) => restoreDraftRowToYahoo(prev, localId));
    },
    removeRow(localId: string): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) => removeDraftRow(prev, localId));
    },
  };
}

function createDraftBulkAndSectorActions(deps: DraftActionsDeps) {
  return {
    applySingleAsset100(): void {
      deps.markDirtyAndClearFeedback();
      deps.setRowErrors({});
      deps.setDraft((prev) => ({
        ...prev,
        rows: [buildSingleHolding100Row(deps.instrumentName, deps.yahooTicker)],
      }));
    },
    applyQuickPaste(items: readonly ParsedXRayHoldingPasteItem[]): void {
      deps.markDirtyAndClearFeedback();
      deps.setRowErrors({});
      deps.setDraft((prev) => ({
        ...prev,
        rows: mergePastedHoldingsIntoDraft(prev.rows, items),
      }));
      deps.setIsQuickPasteOpen(false);
    },
    updateAllocationField(key: DraftAssetAllocationKey, value: string): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) => updateDraftAllocationField(prev, key, value));
    },
    updateSectorField(sector: XRaySector, value: string): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft((prev) => updateDraftSectorField(prev, sector, value));
    },
    clearSectors(): void {
      deps.markDirtyAndClearFeedback();
      deps.setDraft(clearDraftSectors);
    },
  };
}

interface EditorAsyncDeps {
  readonly props: XRayCompositionEditorDrawerProps;
  readonly draft: XRayEditorDraft;
  readonly setDraft: Dispatch<SetStateAction<XRayEditorDraft>>;
  readonly setIsDirty: Dispatch<SetStateAction<boolean>>;
  readonly setActiveTab: Dispatch<SetStateAction<XRayEditorTab>>;
  readonly setIsResetConfirmOpen: Dispatch<SetStateAction<boolean>>;
  readonly setValidationError: Dispatch<SetStateAction<string | null>>;
  readonly setRowErrors: Dispatch<
    SetStateAction<Readonly<Record<string, string>>>
  >;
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
      deps.setIsDirty(true);
    } catch (error) {
      deps.setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo consultar Yahoo Finance.",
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
      deps.setIsDirty(false);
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
      deps.setIsDirty(false);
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
  const {
    open,
    scope,
    targetId,
    instrumentName,
    yahooTicker,
    snapshot,
    initialTab = "holdings",
  } = props;

  const [activeTab, setActiveTab] = useState<XRayEditorTab>(initialTab);
  const [draft, setDraft] = useState<XRayEditorDraft>(() =>
    buildInitialEditorDraft(snapshot),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isQuickPasteOpen, setIsQuickPasteOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>(
    {},
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const lastSessionKeyRef = useRef<string | null>(null);
  const sessionKey = `${scope}:${targetId}`;

  const knownHoldingsQuery = useKnownXRayHoldings({ enabled: open });

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }

    const isFreshSession =
      !wasOpenRef.current || lastSessionKeyRef.current !== sessionKey;
    if (isFreshSession) {
      wasOpenRef.current = true;
      lastSessionKeyRef.current = sessionKey;
      setActiveTab(initialTab);
      setDraft(buildInitialEditorDraft(snapshot));
      setIsDirty(false);
      setIsQuickPasteOpen(false);
      setIsResetConfirmOpen(false);
      setValidationError(null);
      setRowErrors({});
      setActionError(null);
      return;
    }

    if (!isDirty) {
      setDraft(buildInitialEditorDraft(snapshot));
    }
  }, [open, sessionKey, initialTab, snapshot, isDirty]);

  const metrics = useMemo(() => computeDraftMetrics(draft), [draft]);
  const knownHoldings = knownHoldingsQuery.data?.items ?? [];

  function clearFeedback(): void {
    setValidationError(null);
    setActionError(null);
  }

  function markDirtyAndClearFeedback(): void {
    setIsDirty(true);
    clearFeedback();
  }

  const draftActionDeps: DraftActionsDeps = {
    setDraft,
    setRowErrors,
    setIsQuickPasteOpen,
    markDirtyAndClearFeedback,
    instrumentName,
    yahooTicker,
  };
  const rowActions = createDraftRowActions(draftActionDeps);
  const bulkAndSectorActions = createDraftBulkAndSectorActions(draftActionDeps);
  const asyncActions = useXRayEditorAsyncActions({
    props,
    draft,
    setDraft,
    setIsDirty,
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
