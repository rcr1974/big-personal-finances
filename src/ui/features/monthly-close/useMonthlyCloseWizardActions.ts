import { useCallback } from "react";
import { toast } from "sonner";
import {
  type MonthlyClosePayloadInput,
  MonthlyClosePayloadSchema,
  type PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import {
  useCloseEmptyMonth,
  useExecuteMonthlyClose,
  usePreviewMonthlyClose,
  useSaveMonthlyCloseDraft,
} from "@/ui/api/monthly-close.api";
import type { EditableFlowDraft } from "@/ui/features/monthly-close/Step2AccountFlows";
import type { EditableValuationDraft } from "@/ui/features/monthly-close/Step3Valuations";
import {
  formatTimeHHmm,
  getErrorMessage,
} from "@/ui/features/monthly-close/utils";

export interface WizardActionsState {
  readonly setSelectedYearMonth: (ym: string | undefined) => void;
  readonly setFlowOverrides: (
    next: Record<string, EditableFlowDraft>,
  ) => void;
  readonly setValuationOverrides: (
    next: Record<string, EditableValuationDraft>,
  ) => void;
  readonly setPreviewData: (
    next: PreviewMonthlyCloseResponseDto | null,
  ) => void;
  readonly setPreviewError: (msg: string | null) => void;
  readonly setValidationError: (msg: string | null) => void;
  readonly setActionError: (msg: string | null) => void;
  readonly setExecuteError: (msg: string | null) => void;
  readonly setLastSavedAt: (val: string | null) => void;
  readonly setClosedMonthLabel: (val: string | null) => void;
}

export function useMonthlyClosePreviewAction(state: WizardActionsState) {
  const previewMutation = usePreviewMonthlyClose();

  const triggerPreview = useCallback(
    async (payload: MonthlyClosePayloadInput) => {
      const parsed = MonthlyClosePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        state.setPreviewError(
          "Los importes del borrador no son válidos. Revisa los pasos anteriores antes de continuar.",
        );
        return;
      }

      state.setPreviewError(null);
      state.setExecuteError(null);
      try {
        const result = await previewMutation.mutateAsync(parsed.data);
        state.setPreviewData(result);
      } catch (err) {
        state.setPreviewData(null);
        state.setPreviewError(
          getErrorMessage(
            err,
            "No se pudo calcular la previsualización del cierre mensual.",
          ),
        );
      }
    },
    [previewMutation, state],
  );

  return { isPreviewPending: previewMutation.isPending, triggerPreview };
}

function useSaveDraftAction(
  state: WizardActionsState,
  buildPayload: () => MonthlyClosePayloadInput | null,
  pinActiveDraftMonth: () => void,
) {
  const saveDraftMutation = useSaveMonthlyCloseDraft();

  async function handleSaveDraft() {
    const payload = buildPayload();
    if (payload === null) {
      return;
    }
    const parsed = MonthlyClosePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      state.setValidationError(
        "Revisa los importes introducidos antes de guardar el borrador.",
      );
      return;
    }

    state.setValidationError(null);
    state.setActionError(null);
    pinActiveDraftMonth();
    try {
      await saveDraftMutation.mutateAsync(parsed.data);
      state.setLastSavedAt(formatTimeHHmm(new Date()));
      toast.success("Borrador guardado correctamente.");
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo guardar el borrador. Inténtalo de nuevo.",
      );
      state.setActionError(message);
      toast.error(message);
    }
  }

  return {
    isSavingDraft: saveDraftMutation.isPending,
    handleSaveDraft,
  };
}

function useExecuteCloseAction(
  state: WizardActionsState,
  buildPayload: () => MonthlyClosePayloadInput | null,
  pinActiveDraftMonth: () => void,
  isMonthAlreadyClosed: () => boolean,
) {
  const executeMutation = useExecuteMonthlyClose();

  async function handleConfirmClose() {
    const payload = buildPayload();
    if (payload === null) {
      return;
    }
    const parsed = MonthlyClosePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      state.setExecuteError(
        "Los datos del cierre no superaron la validación. Revisa los pasos anteriores.",
      );
      return;
    }

    const executePayload: MonthlyClosePayloadInput = isMonthAlreadyClosed()
      ? { ...parsed.data, allowReclose: true }
      : parsed.data;

    state.setExecuteError(null);
    state.setActionError(null);
    pinActiveDraftMonth();
    try {
      const result = await executeMutation.mutateAsync(executePayload);
      state.setSelectedYearMonth(result.yearMonth);
      state.setFlowOverrides({});
      state.setValuationOverrides({});
      state.setPreviewData(result.summary);
      state.setClosedMonthLabel(formatYearMonthLong(result.yearMonth));
      state.setLastSavedAt(null);
      toast.success(
        `Mes ${formatYearMonthLong(result.yearMonth)} cerrado correctamente.`,
      );
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo confirmar el cierre mensual. Tus cambios siguen intactos.",
      );
      state.setExecuteError(message);
      toast.error(message);
    }
  }

  return {
    isExecuting: executeMutation.isPending,
    handleConfirmClose,
  };
}

export function useMonthlyCloseCommitActions(
  state: WizardActionsState,
  buildPayload: () => MonthlyClosePayloadInput | null,
  pinActiveDraftMonth: () => void,
  isMonthAlreadyClosed: () => boolean,
) {
  const saveDraft = useSaveDraftAction(state, buildPayload, pinActiveDraftMonth);
  const executeClose = useExecuteCloseAction(
    state,
    buildPayload,
    pinActiveDraftMonth,
    isMonthAlreadyClosed,
  );
  const closeEmptyMutation = useCloseEmptyMonth();

  async function handleCloseEmptyMonth(skippedYm: string) {
    if (closeEmptyMutation.isPending) {
      return;
    }
    state.setActionError(null);
    pinActiveDraftMonth();
    try {
      await closeEmptyMutation.mutateAsync({ yearMonth: skippedYm });
      toast.success(
        `${formatYearMonthLong(skippedYm)} cerrado sin actividad correctamente.`,
      );
    } catch (err) {
      const message = getErrorMessage(
        err,
        `No se pudo cerrar ${formatYearMonthLong(skippedYm)} sin actividad.`,
      );
      state.setActionError(message);
      toast.error(message);
    }
  }

  return {
    isSavingDraft: saveDraft.isSavingDraft,
    isExecuting: executeClose.isExecuting,
    isClosingEmpty: closeEmptyMutation.isPending,
    isBusy:
      saveDraft.isSavingDraft ||
      executeClose.isExecuting ||
      closeEmptyMutation.isPending,
    handleSaveDraft: saveDraft.handleSaveDraft,
    handleCloseEmptyMonth,
    handleConfirmClose: executeClose.handleConfirmClose,
  };
}
