import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import type { RefreshInstrumentXRayBatchResponseDto } from "@/shared/contracts/xray.contract";
import {
  useInstrumentXRay,
  useRefreshXRayBatch,
  useXRayOverlap,
} from "@/ui/api/enrichment.api";
import type { OverlapEditTarget } from "@/ui/components/domain/historical/xray/XRayOverlapCoverageStrip";
import {
  buildRefreshBatchItems,
  type XRayOverlapCandidateOption,
} from "@/ui/components/domain/historical/xray/xray-overlap.helpers";

export interface UseXRayOverlapControllerParams {
  readonly scope: MarketDataScope;
  readonly instruments: readonly XRayOverlapCandidateOption[];
}

function notifyBatchRefreshResult(
  summary: RefreshInstrumentXRayBatchResponseDto,
): void {
  const parts: string[] = [];
  if (summary.refreshedCount > 0) {
    parts.push(`${summary.refreshedCount} actualizados`);
  }
  if (summary.unavailableCount > 0) {
    parts.push(`${summary.unavailableCount} sin desglose`);
  }
  if (summary.errorCount > 0) {
    parts.push(`${summary.errorCount} con error`);
  }
  const detail = parts.join(" · ") || "Sin cambios";
  if (summary.refreshedCount === 0 && summary.errorCount > 0) {
    toast.error(`Actualización X-Ray completada: ${detail}.`);
    return;
  }
  toast.success(`X-Ray actualizado: ${detail}.`);
}

function extractQueryErrorMessage(
  isError: boolean,
  error: unknown,
  fallback: string,
): string | null {
  if (!isError) {
    return null;
  }
  return error instanceof Error ? error.message : fallback;
}

function useXRayOverlapSelection(
  instruments: readonly XRayOverlapCandidateOption[],
) {
  const [customSelectedIds, setCustomSelectedIds] = useState<
    readonly string[] | undefined
  >(undefined);

  const validInstrumentIds = useMemo(
    () => new Set(instruments.map((item) => item.id)),
    [instruments],
  );

  useEffect(() => {
    setCustomSelectedIds((prev) => {
      if (prev === undefined) {
        return undefined;
      }
      const filtered = prev.filter((id) => validInstrumentIds.has(id));
      return filtered.length > 0 ? filtered : undefined;
    });
  }, [validInstrumentIds]);

  const defaultSelectedIds = useMemo(
    () => instruments.filter((item) => !item.isBenchmark).map((item) => item.id),
    [instruments],
  );

  const activeSelectedSet = useMemo(
    () => new Set(customSelectedIds ?? defaultSelectedIds),
    [customSelectedIds, defaultSelectedIds],
  );

  function handleToggleInstrument(instrumentId: string) {
    setCustomSelectedIds((prev) => {
      const current = prev ?? defaultSelectedIds;
      if (current.includes(instrumentId)) {
        const next = current.filter((id) => id !== instrumentId);
        return next.length > 0 ? next : current;
      }
      return [...current, instrumentId];
    });
  }

  return {
    customSelectedIds,
    activeSelectedSet,
    isSelectionCustomized: customSelectedIds !== undefined,
    handleToggleInstrument,
    handleRestoreSelection: () => setCustomSelectedIds(undefined),
  };
}

function useXRayOverlapEditorTarget(scope: MarketDataScope) {
  const [editingTarget, setEditingTarget] =
    useState<OverlapEditTarget | null>(null);

  const editorXRayQuery = useInstrumentXRay(scope, editingTarget?.instrumentId, {
    enabled: editingTarget !== null,
  });

  useEffect(() => {
    if (editingTarget === null || !editorXRayQuery.isError) {
      return;
    }
    const message =
      editorXRayQuery.error instanceof Error
        ? editorXRayQuery.error.message
        : "No se pudo cargar la composición X-Ray del instrumento.";
    toast.error(message);
    setEditingTarget(null);
  }, [editingTarget, editorXRayQuery.isError, editorXRayQuery.error]);

  return {
    editingTarget,
    editorData: editorXRayQuery.data,
    isEditorReady:
      editingTarget !== null &&
      !editorXRayQuery.isLoading &&
      editorXRayQuery.data !== undefined,
    handleOpenEditor: (target: OverlapEditTarget) => setEditingTarget(target),
    handleCloseEditor: () => setEditingTarget(null),
  };
}

export function useXRayOverlapController({
  scope,
  instruments,
}: UseXRayOverlapControllerParams) {
  const [analysisMode, setAnalysisMode] =
    useState<XRayOverlapMode>("portfolio_weighted");
  const selection = useXRayOverlapSelection(instruments);
  const editor = useXRayOverlapEditorTarget(scope);

  const effectiveMode: XRayOverlapMode =
    scope === "watchlist" ? "equal" : analysisMode;

  const queryParams = useMemo(
    () => ({
      mode: effectiveMode,
      instrumentIds: selection.customSelectedIds,
    }),
    [effectiveMode, selection.customSelectedIds],
  );

  const overlapQuery = useXRayOverlap(scope, queryParams);
  const refreshBatchMutation = useRefreshXRayBatch();

  const refreshItems = useMemo(
    () => buildRefreshBatchItems(instruments, selection.customSelectedIds),
    [instruments, selection.customSelectedIds],
  );

  function handleRefreshBatch() {
    if (refreshItems.length === 0) {
      return;
    }
    refreshBatchMutation.mutate(
      { scope, items: [...refreshItems], saveYahooTickers: false },
      { onSuccess: notifyBatchRefreshResult },
    );
  }

  return {
    effectiveMode,
    setAnalysisMode,
    overlapQuery,
    data: overlapQuery.data,
    isInitialLoading: overlapQuery.isLoading && overlapQuery.data === undefined,
    loadError: extractQueryErrorMessage(
      overlapQuery.isError,
      overlapQuery.error,
      "No se pudo cargar el análisis de solapamiento X-Ray.",
    ),
    refreshError: extractQueryErrorMessage(
      refreshBatchMutation.isError,
      refreshBatchMutation.error,
      "No se pudo actualizar el X-Ray desde Yahoo Finance.",
    ),
    isRefreshing: refreshBatchMutation.isPending,
    activeSelectedSet: selection.activeSelectedSet,
    isSelectionCustomized: selection.isSelectionCustomized,
    refreshableCount: refreshItems.length,
    handleToggleInstrument: selection.handleToggleInstrument,
    handleRestoreSelection: selection.handleRestoreSelection,
    handleRefreshBatch,
    editingTarget: editor.editingTarget,
    editorData: editor.editorData,
    isEditorReady: editor.isEditorReady,
    handleOpenEditor: editor.handleOpenEditor,
    handleCloseEditor: editor.handleCloseEditor,
  };
}
