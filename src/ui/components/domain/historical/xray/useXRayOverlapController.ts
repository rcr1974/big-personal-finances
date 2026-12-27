import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  MarketDataScope,
  XRayOverlapMode,
} from "@/shared/contracts/enums.contract";
import {
  useRefreshXRayBatch,
  useXRayOverlap,
} from "@/ui/api/enrichment.api";
import {
  buildRefreshBatchItems,
  type XRayOverlapCandidateOption,
} from "@/ui/components/domain/historical/xray/xray-overlap.helpers";

export interface UseXRayOverlapControllerParams {
  readonly scope: MarketDataScope;
  readonly instruments: readonly XRayOverlapCandidateOption[];
}

export function useXRayOverlapController({
  scope,
  instruments,
}: UseXRayOverlapControllerParams) {
  const [analysisMode, setAnalysisMode] =
    useState<XRayOverlapMode>("portfolio_weighted");
  const [customSelectedIds, setCustomSelectedIds] = useState<
    readonly string[] | undefined
  >(undefined);

  const effectiveMode: XRayOverlapMode =
    scope === "watchlist" ? "equal" : analysisMode;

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

  const queryParams = useMemo(
    () => ({
      mode: effectiveMode,
      instrumentIds: customSelectedIds,
    }),
    [effectiveMode, customSelectedIds],
  );

  const overlapQuery = useXRayOverlap(scope, queryParams);
  const refreshBatchMutation = useRefreshXRayBatch();

  const defaultSelectedIds = useMemo(
    () => instruments.filter((item) => !item.isBenchmark).map((item) => item.id),
    [instruments],
  );

  const activeSelectedSet = useMemo(
    () => new Set(customSelectedIds ?? defaultSelectedIds),
    [customSelectedIds, defaultSelectedIds],
  );

  const refreshItems = useMemo(
    () => buildRefreshBatchItems(instruments, customSelectedIds),
    [instruments, customSelectedIds],
  );

  function handleToggleInstrument(instrumentId: string) {
    setCustomSelectedIds((prev) => {
      const current = prev ?? defaultSelectedIds;
      const exists = current.includes(instrumentId);
      if (exists) {
        const next = current.filter((id) => id !== instrumentId);
        return next.length > 0 ? next : current;
      }
      return [...current, instrumentId];
    });
  }

  function handleRestoreSelection() {
    setCustomSelectedIds(undefined);
  }

  function handleRefreshBatch() {
    if (refreshItems.length === 0) {
      return;
    }

    refreshBatchMutation.mutate(
      {
        scope,
        items: [...refreshItems],
        saveYahooTickers: false,
      },
      {
        onSuccess: (summary) => {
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
        },
      },
    );
  }

  const loadError = overlapQuery.isError
    ? overlapQuery.error instanceof Error
      ? overlapQuery.error.message
      : "No se pudo cargar el análisis de solapamiento X-Ray."
    : null;

  const refreshError = refreshBatchMutation.isError
    ? refreshBatchMutation.error instanceof Error
      ? refreshBatchMutation.error.message
      : "No se pudo actualizar el X-Ray desde Yahoo Finance."
    : null;

  return {
    effectiveMode,
    setAnalysisMode,
    overlapQuery,
    data: overlapQuery.data,
    isInitialLoading: overlapQuery.isLoading && overlapQuery.data === undefined,
    loadError,
    refreshError,
    isRefreshing: refreshBatchMutation.isPending,
    activeSelectedSet,
    isSelectionCustomized: customSelectedIds !== undefined,
    refreshableCount: refreshItems.length,
    handleToggleInstrument,
    handleRestoreSelection,
    handleRefreshBatch,
  };
}
