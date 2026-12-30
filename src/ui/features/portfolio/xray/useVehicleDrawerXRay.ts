import { useEffect, useMemo, useState } from "react";
import {
  type KnownXRayHoldingDto,
  MAX_XRAY_HOLDINGS,
} from "@/shared/contracts/xray.contract";
import {
  useKnownXRayHoldings,
  usePreviewYahooXRay,
  useVehicleXRay,
} from "@/ui/api/enrichment.api";
import {
  buildInitialEditorDraft,
  mergeYahooPreviewIntoDraft,
} from "@/ui/components/domain/historical/xray/editor/xray-editor.helpers";
import type { XRayEditorDraft } from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { computeDraftMetrics } from "@/ui/components/domain/historical/xray/editor/xray-editor-validation.helpers";
import {
  createDrawerXRayBulkActions,
  createDrawerXRayMutators,
  type DrawerFeedbackState,
  type DrawerPanelsState,
  INITIAL_DRAWER_FEEDBACK,
  INITIAL_DRAWER_PANELS,
  INITIAL_INLINE_HOLDING,
  type InlineHoldingInputState,
} from "./vehicle-drawer-xray.helpers";

export interface UseVehicleDrawerXRayParams {
  readonly open: boolean;
  readonly vehicleId: string | null;
  readonly vehicleName: string;
  readonly yahooTicker: string;
}

function useDrawerXRayYahooFetch(params: {
  readonly yahooTicker: string;
  readonly onMerged: (
    updater: (prev: XRayEditorDraft) => XRayEditorDraft,
    note: string,
  ) => void;
  readonly onError: (message: string) => void;
}) {
  const previewYahooMutation = usePreviewYahooXRay();

  async function handleFetchFromYahoo(): Promise<void> {
    const cleanTicker = params.yahooTicker.trim().toUpperCase();
    if (cleanTicker.length === 0) {
      return;
    }
    try {
      const preview = await previewYahooMutation.mutateAsync({
        yahooTicker: cleanTicker,
      });
      const note =
        preview.topHoldings.length > 0
          ? `Precargadas ${preview.topHoldings.length} posiciones desde Yahoo Finance. Puedes complementar o añadir más manualmente (hasta ${MAX_XRAY_HOLDINGS}).`
          : "Yahoo Finance no publica posiciones para este ticker. Puedes añadirlas manualmente o pegarlas en bloque.";
      params.onMerged((prev) => mergeYahooPreviewIntoDraft(prev, preview), note);
    } catch (error) {
      params.onError(
        error instanceof Error
          ? error.message
          : "No se pudo consultar la composición en Yahoo Finance.",
      );
    }
  }

  return { isPreviewing: previewYahooMutation.isPending, handleFetchFromYahoo };
}

export function useVehicleDrawerXRay({
  open,
  vehicleId,
  vehicleName,
  yahooTicker,
}: UseVehicleDrawerXRayParams) {
  const [panels, setPanels] = useState<DrawerPanelsState>(INITIAL_DRAWER_PANELS);
  const [draft, setDraft] = useState<XRayEditorDraft>(() =>
    buildInitialEditorDraft(null),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [feedback, setFeedback] = useState<DrawerFeedbackState>(
    INITIAL_DRAWER_FEEDBACK,
  );
  const [inlineInput, setInlineInput] = useState<InlineHoldingInputState>(
    INITIAL_INLINE_HOLDING,
  );

  const vehicleXRayQuery = useVehicleXRay(vehicleId ?? undefined, {
    enabled: open && vehicleId !== null,
  });
  const knownHoldingsQuery = useKnownXRayHoldings({
    enabled: open && panels.sectionOpen,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setPanels(INITIAL_DRAWER_PANELS);
    setDraft(buildInitialEditorDraft(null));
    setIsDirty(false);
    setFeedback(INITIAL_DRAWER_FEEDBACK);
    setInlineInput(INITIAL_INLINE_HOLDING);
  }, [open, vehicleId]);

  const existingSnapshot = vehicleXRayQuery.data?.snapshot ?? null;
  useEffect(() => {
    if (open && vehicleId !== null && !isDirty && existingSnapshot !== null) {
      setDraft(buildInitialEditorDraft(existingSnapshot));
    }
  }, [open, vehicleId, isDirty, existingSnapshot]);

  const metrics = useMemo(() => computeDraftMetrics(draft), [draft]);
  const knownHoldings: readonly KnownXRayHoldingDto[] =
    knownHoldingsQuery.data?.items ?? [];

  function markDirty(): void {
    setIsDirty(true);
    setFeedback((prev) => ({ ...prev, validationError: null, previewError: null }));
  }

  const mutators = createDrawerXRayMutators({
    setDraft,
    setRowErrors: (updater) =>
      setFeedback((prev) => ({
        ...prev,
        rowErrors:
          typeof updater === "function" ? updater(prev.rowErrors) : updater,
      })),
    markDirty,
  });

  const bulkActions = createDrawerXRayBulkActions({
    draft,
    isDirty,
    inlineInput,
    vehicleName,
    yahooTicker,
    setDraft,
    setPanels,
    setFeedback,
    setInlineInput,
    markDirty,
  });

  const yahooFetch = useDrawerXRayYahooFetch({
    yahooTicker,
    onMerged: (updater, note) => {
      setDraft(updater);
      setIsDirty(true);
      setPanels((prev) => ({ ...prev, sectionOpen: true }));
      setFeedback((prev) => ({
        ...prev,
        previewError: null,
        validationError: null,
        previewNote: note,
      }));
    },
    onError: (message) =>
      setFeedback((prev) => ({ ...prev, previewError: message })),
  });

  return {
    panels,
    draft,
    metrics,
    knownHoldings,
    feedback,
    inlineInput,
    ...yahooFetch,
    ...bulkActions,
    ...mutators,
  };
}
