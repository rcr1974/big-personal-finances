import { useCallback, useState } from "react";
import { toast } from "sonner";
import type {
  PreviewMonthlyCloseResponseDto,
  SuggestedMonthlyCloseValuationDto,
} from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import {
  useMonthlyCloseDraft,
  usePinMonthlyCloseDraftCache,
} from "@/ui/api/monthly-close.api";
import type { EditableFlowDraft } from "@/ui/features/monthly-close/Step2AccountFlows";
import type { EditableValuationDraft } from "@/ui/features/monthly-close/Step3Valuations";
import {
  useMonthlyCloseCommitActions,
  useMonthlyClosePreviewAction,
} from "@/ui/features/monthly-close/useMonthlyCloseWizardActions";
import {
  buildMonthlyClosePayload,
  validateMonthlyCloseStep,
  WIZARD_STEPS,
  type WizardStep,
} from "@/ui/features/monthly-close/utils";

export function mergeYahooSuggestionsIntoOverrides(
  prev: Readonly<Record<string, EditableValuationDraft>>,
  suggestions: readonly SuggestedMonthlyCloseValuationDto[],
): Record<string, EditableValuationDraft> {
  const next = new Map<string, EditableValuationDraft>(Object.entries(prev));
  for (const item of suggestions) {
    next.set(item.vehicleId, {
      totalValueCents: item.suggestedTotalValueCents,
      infoUnits: item.infoUnits,
      infoUnitPriceCents: item.suggestedUnitPriceCents,
      yahooSuggestionMeta: {
        yahooTicker: item.yahooTicker,
        closePrice: item.closePrice,
        lastTradingDate: item.lastTradingDate,
        infoUnits: item.infoUnits,
      },
    });
  }
  return Object.fromEntries(next);
}

function useWizardFormStatusState() {
  const [previewData, setPreviewData] =
    useState<PreviewMonthlyCloseResponseDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [executeError, setExecuteError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [closedMonthLabel, setClosedMonthLabel] = useState<string | null>(null);

  function clearEditErrors() {
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setClosedMonthLabel(null);
  }

  function resetStatus() {
    setPreviewData(null);
    setPreviewError(null);
    setLastSavedAt(null);
    clearEditErrors();
  }

  return {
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
    clearEditErrors,
    resetStatus,
  };
}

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
  const status = useWizardFormStatusState();

  function resetWizardStateForMonth(nextYearMonth: string) {
    setSelectedYearMonth(nextYearMonth);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setFlowOverrides({});
    setValuationOverrides({});
    status.resetStatus();
  }

  function handleUpdateFlow(accountId: string, next: EditableFlowDraft) {
    status.clearEditErrors();
    setFlowOverrides((prev) => ({ ...prev, [accountId]: next }));
  }

  function handleUpdateValuation(
    vehicleId: string,
    next: EditableValuationDraft,
  ) {
    status.clearEditErrors();
    status.setPreviewData(null);
    setValuationOverrides((prev) => ({ ...prev, [vehicleId]: next }));
  }

  function handleApplyYahooSuggestions(
    suggestions: readonly SuggestedMonthlyCloseValuationDto[],
  ) {
    if (suggestions.length === 0) {
      return;
    }
    status.clearEditErrors();
    status.setPreviewData(null);
    setValuationOverrides((prev) =>
      mergeYahooSuggestionsIntoOverrides(prev, suggestions),
    );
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
    ...status,
    resetWizardStateForMonth,
    handleUpdateFlow,
    handleUpdateValuation,
    handleApplyYahooSuggestions,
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
  const isMonthAlreadyClosed = useCallback(
    () => (draft?.isMonthClosed ?? false) || state.closedMonthLabel !== null,
    [draft?.isMonthClosed, state.closedMonthLabel],
  );
  const commit = useMonthlyCloseCommitActions(
    state,
    buildPayload,
    pinActiveDraftMonth,
    isMonthAlreadyClosed,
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
