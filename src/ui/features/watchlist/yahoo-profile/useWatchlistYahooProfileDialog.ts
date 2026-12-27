import { useCallback, useEffect, useRef, useState } from "react";
import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type {
  PreviewWatchlistYahooProfileResponseDto,
  WatchlistProfileCurrentValues,
  WatchlistProfileProposedPatchDto,
} from "@/shared/contracts/profile-enrichment.contract";
import { usePreviewWatchlistYahooProfile } from "@/ui/api/market-data.api";

export interface UseWatchlistYahooProfileDialogOptions {
  readonly open: boolean;
  readonly yahooTicker: string;
  readonly instrumentId?: string | undefined;
  readonly currentValues?: WatchlistProfileCurrentValues | undefined;
  readonly onApplySelected: (
    selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
    proposedPatch: WatchlistProfileProposedPatchDto,
  ) => Promise<void> | void;
  readonly onClose: () => void;
}

function getDefaultSelection(
  preview: PreviewWatchlistYahooProfileResponseDto,
): Set<ProfileEnrichFieldKey> {
  return new Set(
    preview.fields
      .filter((field) => field.defaultSelected && field.selectable)
      .map((field) => field.key),
  );
}

function resolveErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.length > 0
    ? err.message
    : fallback;
}

function useProfileSelectionState(
  preview: PreviewWatchlistYahooProfileResponseDto | null,
) {
  const [selectedKeys, setSelectedKeys] = useState<
    ReadonlySet<ProfileEnrichFieldKey>
  >(() => new Set());

  const resetSelection = useCallback(
    (nextPreview: PreviewWatchlistYahooProfileResponseDto | null) => {
      setSelectedKeys(
        nextPreview !== null ? getDefaultSelection(nextPreview) : new Set(),
      );
    },
    [],
  );

  const toggleField = useCallback(
    (key: ProfileEnrichFieldKey) => {
      const field = preview?.fields.find((item) => item.key === key);
      if (field === undefined || !field.selectable) {
        return;
      }
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) {
          next.delete(key);
        } else {
          next.add(key);
        }
        return next;
      });
    },
    [preview],
  );

  const selectOnlyEmpty = useCallback(() => {
    if (preview === null) {
      return;
    }
    setSelectedKeys(
      new Set(
        preview.fields
          .filter((field) => field.status === "new" && field.selectable)
          .map((field) => field.key),
      ),
    );
  }, [preview]);

  const selectAllAvailable = useCallback(() => {
    if (preview === null) {
      return;
    }
    setSelectedKeys(
      new Set(
        preview.fields
          .filter((field) => field.selectable)
          .map((field) => field.key),
      ),
    );
  }, [preview]);

  const clearSelection = useCallback(() => {
    setSelectedKeys(new Set());
  }, []);

  return {
    selectedKeys,
    selectedCount: selectedKeys.size,
    selectableCount:
      preview?.fields.filter((field) => field.selectable).length ?? 0,
    resetSelection,
    toggleField,
    selectOnlyEmpty,
    selectAllAvailable,
    clearSelection,
  };
}

function useProfilePreviewRequest(params: {
  readonly open: boolean;
  readonly yahooTicker: string;
  readonly instrumentId?: string | undefined;
  readonly currentValues?: WatchlistProfileCurrentValues | undefined;
  readonly onResetPreview: (
    next: PreviewWatchlistYahooProfileResponseDto | null,
  ) => void;
}) {
  const { open, yahooTicker, instrumentId, currentValues, onResetPreview } =
    params;
  const previewMutation = usePreviewWatchlistYahooProfile();
  const mutateAsyncRef = useRef(previewMutation.mutateAsync);
  mutateAsyncRef.current = previewMutation.mutateAsync;
  const currentValuesRef = useRef(currentValues);
  currentValuesRef.current = currentValues;
  const requestSeqRef = useRef(0);

  const [preview, setPreview] =
    useState<PreviewWatchlistYahooProfileResponseDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const runPreview = useCallback(async () => {
    const trimmedTicker = yahooTicker.trim().toUpperCase();
    if (trimmedTicker.length === 0) {
      setPreview(null);
      setErrorMessage("Indica primero un ticker de Yahoo Finance válido.");
      setIsLoading(false);
      return;
    }

    const requestId = requestSeqRef.current + 1;
    requestSeqRef.current = requestId;
    setIsLoading(true);
    setErrorMessage(null);
    setPreview(null);
    onResetPreview(null);

    try {
      const response = await mutateAsyncRef.current({
        yahooTicker: trimmedTicker,
        ...(instrumentId !== undefined ? { instrumentId } : {}),
        ...(currentValuesRef.current !== undefined
          ? { currentValues: currentValuesRef.current }
          : {}),
      });
      if (requestSeqRef.current !== requestId) {
        return;
      }
      setPreview(response);
      onResetPreview(response);
    } catch (err) {
      if (requestSeqRef.current !== requestId) {
        return;
      }
      setErrorMessage(
        resolveErrorMessage(
          err,
          "No se pudo consultar la ficha en Yahoo Finance.",
        ),
      );
    } finally {
      if (requestSeqRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [yahooTicker, instrumentId, onResetPreview]);

  useEffect(() => {
    if (open) {
      void runPreview();
    } else {
      requestSeqRef.current += 1;
    }
  }, [open, runPreview]);

  return {
    preview,
    isLoading,
    errorMessage,
    retry: () => {
      void runPreview();
    },
  };
}

export function useWatchlistYahooProfileDialog({
  open,
  yahooTicker,
  instrumentId,
  currentValues,
  onApplySelected,
  onClose,
}: UseWatchlistYahooProfileDialogOptions) {
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [previewState, setPreviewState] =
    useState<PreviewWatchlistYahooProfileResponseDto | null>(null);

  const selection = useProfileSelectionState(previewState);
  const { resetSelection } = selection;

  const handleResetPreview = useCallback(
    (next: PreviewWatchlistYahooProfileResponseDto | null) => {
      setPreviewState(next);
      resetSelection(next);
      setApplyError(null);
    },
    [resetSelection],
  );

  const request = useProfilePreviewRequest({
    open,
    yahooTicker,
    instrumentId,
    currentValues,
    onResetPreview: handleResetPreview,
  });

  const handleConfirmApply = useCallback(async () => {
    if (
      request.preview === null ||
      selection.selectedCount === 0 ||
      isApplying
    ) {
      return;
    }
    setIsApplying(true);
    setApplyError(null);
    try {
      await onApplySelected(
        selection.selectedKeys,
        request.preview.proposedPatch,
      );
      onClose();
    } catch (err) {
      setApplyError(
        resolveErrorMessage(
          err,
          "No se pudieron aplicar los campos seleccionados.",
        ),
      );
    } finally {
      setIsApplying(false);
    }
  }, [
    request.preview,
    selection.selectedCount,
    selection.selectedKeys,
    isApplying,
    onApplySelected,
    onClose,
  ]);

  return {
    preview: request.preview,
    isLoading: request.isLoading,
    errorMessage: request.errorMessage,
    retry: request.retry,
    isApplying,
    applyError,
    handleConfirmApply,
    ...selection,
  };
}
