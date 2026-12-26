import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  type MonthlyClosePayloadInput,
  MonthlyClosePayloadSchema,
  type PreviewMonthlyCloseResponseDto,
  type SuggestedMonthlyCloseValuationDto,
} from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import {
  useCloseEmptyMonth,
  useExecuteMonthlyClose,
  useMonthlyCloseDraft,
  usePinMonthlyCloseDraftCache,
  usePreviewMonthlyClose,
  useSaveMonthlyCloseDraft,
} from "@/ui/api/monthly-close.api";
import type { EditableFlowDraft } from "@/ui/features/monthly-close/Step2AccountFlows";
import type { EditableValuationDraft } from "@/ui/features/monthly-close/Step3Valuations";
import {
  buildMonthlyClosePayload,
  formatTimeHHmm,
  getErrorMessage,
  validateMonthlyCloseStep,
  WIZARD_STEPS,
  type WizardStep,
} from "@/ui/features/monthly-close/utils";

function useWizardLocalState() {
  const [selectedYearMonth, setSelectedYearMonth] = useState<
    string | undefined
  >(undefined);
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(1);
  const [flowOverrides, setFlowOverrides] = useState<
    Record<string, EditableFlowDraft>
  >({});
  const [valuationOverrides, setValuationOverrides] = useState<
    Record<string, EditableValuationDraft>
  >({});
  const [previewData, setPreviewData] =
    useState<PreviewMonthlyCloseResponseDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [executeError, setExecuteError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [closedMonthLabel, setClosedMonthLabel] = useState<string | null>(null);

  function resetWizardStateForMonth(nextYearMonth: string) {
    setSelectedYearMonth(nextYearMonth);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setFlowOverrides({});
    setValuationOverrides({});
    setPreviewData(null);
    setPreviewError(null);
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setLastSavedAt(null);
    setClosedMonthLabel(null);
  }

  function clearEditErrors() {
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setClosedMonthLabel(null);
  }

  function handleUpdateFlow(accountId: string, next: EditableFlowDraft) {
    clearEditErrors();
    setFlowOverrides((prev) => ({ ...prev, [accountId]: next }));
  }

  function handleUpdateValuation(
    vehicleId: string,
    next: EditableValuationDraft,
  ) {
    clearEditErrors();
    setPreviewData(null);
    setValuationOverrides((prev) => ({ ...prev, [vehicleId]: next }));
  }

  function handleApplyYahooSuggestions(
    suggestions: readonly SuggestedMonthlyCloseValuationDto[],
  ) {
    if (suggestions.length === 0) {
      return;
    }
    clearEditErrors();
    setPreviewData(null);
    setValuationOverrides((prev) => {
      const next = { ...prev };
      for (const item of suggestions) {
        next[item.vehicleId] = {
          totalValueCents: item.suggestedTotalValueCents,
          infoUnits: item.infoUnits,
          infoUnitPriceCents: item.suggestedUnitPriceCents,
          yahooSuggestionMeta: {
            yahooTicker: item.yahooTicker,
            closePrice: item.closePrice,
            lastTradingDate: item.lastTradingDate,
            infoUnits: item.infoUnits,
          },
        };
      }
      return next;
    });
    const count = suggestions.length;
    toast.success(
      `${count} ${count === 1 ? "sugerencia cargada" : "sugerencias cargadas"} al borrador editable.`,
    );
  }

  return {
    selectedYearMonth,
    setSelectedYearMonth,
    currentStep,
    setCurrentStep,
    maxVisitedStep,
    setMaxVisitedStep,
    flowOverrides,
    setFlowOverrides,
    valuationOverrides,
    setValuationOverrides,
    previewData,
    setPreviewData,
    previewError,
    setPreviewError,
    validationError,
    setValidationError,
    actionError,
    setActionError,
    executeError,
    setExecuteError,
    lastSavedAt,
    setLastSavedAt,
    closedMonthLabel,
    setClosedMonthLabel,
    resetWizardStateForMonth,
    handleUpdateFlow,
    handleUpdateValuation,
    handleApplyYahooSuggestions,
  };
}

type WizardLocalState = ReturnType<typeof useWizardLocalState>;

function useMonthlyClosePreviewAction(state: WizardLocalState) {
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

function useMonthlyCloseCommitActions(
  state: WizardLocalState,
  buildPayload: () => MonthlyClosePayloadInput | null,
  pinActiveDraftMonth: () => void,
) {
  const saveDraftMutation = useSaveMonthlyCloseDraft();
  const executeMutation = useExecuteMonthlyClose();
  const closeEmptyMutation = useCloseEmptyMonth();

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

    state.setExecuteError(null);
    state.setActionError(null);
    pinActiveDraftMonth();
    try {
      const result = await executeMutation.mutateAsync(parsed.data);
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
    isSavingDraft: saveDraftMutation.isPending,
    isExecuting: executeMutation.isPending,
    isClosingEmpty: closeEmptyMutation.isPending,
    isBusy:
      saveDraftMutation.isPending ||
      executeMutation.isPending ||
      closeEmptyMutation.isPending,
    handleSaveDraft,
    handleCloseEmptyMonth,
    handleConfirmClose,
  };
}

export function useMonthlyCloseWizard() {
  const state = useWizardLocalState();
  const draftQuery = useMonthlyCloseDraft(state.selectedYearMonth);
  const pinDraftCache = usePinMonthlyCloseDraftCache();
  const draft = draftQuery.data;

  const pinActiveDraftMonth = useCallback(() => {
    if (state.selectedYearMonth === undefined && draft !== undefined) {
      pinDraftCache(draft);
      state.setSelectedYearMonth(draft.yearMonth);
    }
  }, [draft, pinDraftCache, state]);

  const buildPayload = useCallback(
    () =>
      buildMonthlyClosePayload(
        draft,
        state.flowOverrides,
        state.valuationOverrides,
      ),
    [draft, state.flowOverrides, state.valuationOverrides],
  );

  const preview = useMonthlyClosePreviewAction(state);
  const commit = useMonthlyCloseCommitActions(
    state,
    buildPayload,
    pinActiveDraftMonth,
  );

  function goToStep(nextStep: WizardStep) {
    if (nextStep > state.currentStep) {
      const stepError = validateMonthlyCloseStep({
        step: state.currentStep,
        draft,
        flowOverrides: state.flowOverrides,
        valuationOverrides: state.valuationOverrides,
      });
      if (stepError !== null) {
        state.setValidationError(stepError);
        return;
      }
    }

    state.setValidationError(null);
    state.setActionError(null);
    state.setCurrentStep(nextStep);
    state.setMaxVisitedStep((prev) => (nextStep > prev ? nextStep : prev));

    if (nextStep === 4) {
      const payload = buildPayload();
      if (payload !== null) {
        void preview.triggerPreview(payload);
      }
    }
  }

  const activeYearMonth = state.selectedYearMonth ?? draft?.yearMonth ?? "";
  const activeMonthLabel =
    activeYearMonth.length > 0 ? formatYearMonthLong(activeYearMonth) : "";

  return {
    draftQuery,
    draft,
    activeYearMonth,
    activeMonthLabel,
    activeStepMeta: WIZARD_STEPS[state.currentStep - 1] ?? WIZARD_STEPS[0],
    currentStep: state.currentStep,
    maxVisitedStep: state.maxVisitedStep,
    flowOverrides: state.flowOverrides,
    valuationOverrides: state.valuationOverrides,
    previewData: state.previewData,
    setPreviewData: state.setPreviewData,
    previewError: state.previewError,
    validationError: state.validationError,
    actionError: state.actionError,
    executeError: state.executeError,
    lastSavedAt: state.lastSavedAt,
    closedMonthLabel: state.closedMonthLabel,
    resetWizardStateForMonth: state.resetWizardStateForMonth,
    goToStep,
    handleNextStep: () => {
      if (state.currentStep < 4) {
        goToStep((state.currentStep + 1) as WizardStep);
      }
    },
    handlePreviousStep: () => {
      if (state.currentStep > 1) {
        state.setValidationError(null);
        state.setCurrentStep((state.currentStep - 1) as WizardStep);
      }
    },
    handleUpdateFlow: state.handleUpdateFlow,
    handleUpdateValuation: state.handleUpdateValuation,
    handleApplyYahooSuggestions: state.handleApplyYahooSuggestions,
    retryPreview: () => {
      const payload = buildPayload();
      if (payload !== null) {
        void preview.triggerPreview(payload);
      }
    },
    ...preview,
    ...commit,
  };
}
