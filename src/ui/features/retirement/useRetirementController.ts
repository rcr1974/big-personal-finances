import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  EvaluateRetirementInput,
  GetRetirementDefaultsResponseDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  useRetirementDefaults,
  useRetirementEvaluate,
  useRetirementScenarios,
} from "@/ui/api/retirement.api";
import {
  areScenarioParamsEqual,
  scenarioDtoToParams,
  validateScenarioDraft,
} from "@/ui/features/retirement/retirement.helpers";
import {
  type ScenarioDialogMode,
  pickAlternateScenarioId,
  pickInitialScenarioA,
  useRetirementMutations,
} from "@/ui/features/retirement/useRetirementMutations";

export type { ScenarioDialogMode };

const EVALUATE_DEBOUNCE_MS = 250;

function isDatabaseEmptyForRetirement(
  defaults: GetRetirementDefaultsResponseDto | undefined,
  scenarios: readonly RetirementScenarioDto[],
): boolean {
  if (defaults === undefined) {
    return false;
  }
  return (
    defaults.initialLiquidCapitalCents === 0 &&
    defaults.illiquidAssetsCents === 0 &&
    defaults.closedMonthsSampleCount === 0 &&
    scenarios.length === 0
  );
}

function useDebouncedScenario(
  value: RetirementScenarioParamsDto | null,
  immediateKey: string | null,
): RetirementScenarioParamsDto | null {
  const [debounced, setDebounced] =
    useState<RetirementScenarioParamsDto | null>(value);
  const lastImmediateKeyRef = useRef<string | null>(immediateKey);

  useEffect(() => {
    if (value === null) {
      setDebounced(null);
      return;
    }
    if (debounced === null || lastImmediateKeyRef.current !== immediateKey) {
      lastImmediateKeyRef.current = immediateKey;
      setDebounced(value);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, EVALUATE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value, immediateKey, debounced]);

  return debounced;
}

function useHydratedScenarioState(
  defaults: GetRetirementDefaultsResponseDto | undefined,
  scenarios: readonly RetirementScenarioDto[],
  ready: boolean,
) {
  const [hydrated, setHydrated] = useState(false);
  const [selectedScenarioAId, setSelectedScenarioAId] = useState<string | null>(
    null,
  );
  const [draftA, setDraftA] = useState<RetirementScenarioParamsDto | null>(
    null,
  );
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [selectedScenarioBId, setSelectedScenarioBId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (hydrated || !ready || defaults === undefined) {
      return;
    }
    const initialA = pickInitialScenarioA(scenarios);
    const initialId = initialA?.id ?? null;
    setSelectedScenarioAId(initialId);
    setDraftA(
      initialA !== null
        ? scenarioDtoToParams(initialA)
        : defaults.suggestedScenario,
    );
    const altId = pickAlternateScenarioId(scenarios, initialId);
    setSelectedScenarioBId(altId);
    setCompareEnabled(altId !== null);
    setHydrated(true);
  }, [hydrated, ready, defaults, scenarios]);

  return {
    hydrated,
    selectedScenarioAId,
    setSelectedScenarioAId,
    draftA,
    setDraftA,
    compareEnabled,
    setCompareEnabled,
    selectedScenarioBId,
    setSelectedScenarioBId,
  };
}

function buildEvaluateInput(
  debouncedDraftA: RetirementScenarioParamsDto | null,
  scenarioB: RetirementScenarioDto | null,
  includeStressTest: boolean,
): EvaluateRetirementInput | null {
  if (
    debouncedDraftA === null ||
    Object.keys(validateScenarioDraft(debouncedDraftA)).length > 0
  ) {
    return null;
  }
  return {
    scenarioA: debouncedDraftA,
    scenarioB: scenarioB !== null ? scenarioDtoToParams(scenarioB) : null,
    includeStressTest,
  };
}

function buildScenarioHandlers(params: {
  readonly scenarios: readonly RetirementScenarioDto[];
  readonly state: ReturnType<typeof useHydratedScenarioState>;
  readonly refetchDefaults: () => Promise<unknown>;
}) {
  const { scenarios, state, refetchDefaults } = params;

  const updateDraftA = (patch: Partial<RetirementScenarioParamsDto>) =>
    state.setDraftA((prev) => (prev === null ? null : { ...prev, ...patch }));

  const selectScenarioA = (id: string) => {
    const found = scenarios.find((item) => item.id === id);
    if (found === undefined) return;
    state.setSelectedScenarioAId(found.id);
    state.setDraftA(scenarioDtoToParams(found));
    if (state.selectedScenarioBId === found.id) {
      state.setSelectedScenarioBId(pickAlternateScenarioId(scenarios, found.id));
    }
  };

  const toggleCompare = (nextEnabled: boolean) => {
    state.setCompareEnabled(nextEnabled);
    if (nextEnabled && state.selectedScenarioBId === null) {
      state.setSelectedScenarioBId(
        pickAlternateScenarioId(scenarios, state.selectedScenarioAId),
      );
    }
  };

  const reloadFromDefaults = async () => {
    await refetchDefaults();
    updateDraftA({ initialLiquidCapitalCents: null });
    toast.success("Datos precargados actualizados desde tu patrimonio.");
  };

  return { updateDraftA, selectScenarioA, toggleCompare, reloadFromDefaults };
}

export function useRetirementController() {
  const defaultsQuery = useRetirementDefaults();
  const scenariosQuery = useRetirementScenarios();
  const scenarios = useMemo(
    () => scenariosQuery.data?.scenarios ?? [],
    [scenariosQuery.data],
  );
  const [manualStartDismissed, setManualStartDismissed] = useState(false);
  const [stressEnabled, setStressEnabled] = useState(false);
  const [nameDialogMode, setNameDialogMode] =
    useState<ScenarioDialogMode | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const state = useHydratedScenarioState(
    defaultsQuery.data,
    scenarios,
    defaultsQuery.isSuccess && scenariosQuery.isSuccess,
  );
  const validationErrors = useMemo(
    () => (state.draftA !== null ? validateScenarioDraft(state.draftA) : {}),
    [state.draftA],
  );
  const debouncedDraftA = useDebouncedScenario(
    state.draftA,
    state.selectedScenarioAId,
  );
  const scenarioB =
    state.compareEnabled && state.selectedScenarioBId !== null
      ? (scenarios.find((item) => item.id === state.selectedScenarioBId) ??
        null)
      : null;
  const evaluateInput = useMemo(
    () => buildEvaluateInput(debouncedDraftA, scenarioB, stressEnabled),
    [debouncedDraftA, scenarioB, stressEnabled],
  );
  const showEmptyState =
    !manualStartDismissed &&
    isDatabaseEmptyForRetirement(defaultsQuery.data, scenarios);
  const evaluateQuery = useRetirementEvaluate(evaluateInput, {
    enabled: state.hydrated && !showEmptyState,
  });

  const selectedScenarioA =
    scenarios.find((item) => item.id === state.selectedScenarioAId) ?? null;
  const isDirty =
    state.draftA !== null &&
    (selectedScenarioA === null ||
      !areScenarioParamsEqual(
        state.draftA,
        scenarioDtoToParams(selectedScenarioA),
      ));

  const mutations = useRetirementMutations({
    draftA: state.draftA,
    selectedScenarioAId: state.selectedScenarioAId,
    selectedScenarioBId: state.selectedScenarioBId,
    scenarios,
    defaults: defaultsQuery.data,
    onSelectA: (id, nextDraft) => {
      state.setSelectedScenarioAId(id);
      state.setDraftA(nextDraft);
    },
    onSelectB: state.setSelectedScenarioBId,
    onCloseNameDialog: () => setNameDialogMode(null),
    onCloseDeleteDialog: () => setDeleteDialogOpen(false),
    onOpenCreateDialog: () => setNameDialogMode("create"),
  });

  const handlers = buildScenarioHandlers({
    scenarios,
    state,
    refetchDefaults: () => defaultsQuery.refetch(),
  });

  const requestStressTest = () => setStressEnabled(true);
  const recalculateStressTest = () => {
    if (!stressEnabled) {
      setStressEnabled(true);
      return;
    }
    void evaluateQuery.refetch();
  };

  return {
    defaultsQuery,
    scenariosQuery,
    evaluateQuery,
    scenarios,
    selectedScenarioA,
    selectedScenarioAId: state.selectedScenarioAId,
    selectedScenarioB: scenarioB,
    selectedScenarioBId: state.selectedScenarioBId,
    draftA: state.draftA,
    compareEnabled: state.compareEnabled,
    stressEnabled,
    validationErrors,
    isDraftValid:
      state.draftA !== null && Object.keys(validationErrors).length === 0,
    isDirty,
    showEmptyState,
    nameDialogMode,
    deleteDialogOpen,
    setNameDialogMode,
    setDeleteDialogOpen,
    startManualSimulation: () => setManualStartDismissed(true),
    selectScenarioB: state.setSelectedScenarioBId,
    requestStressTest,
    recalculateStressTest,
    ...handlers,
    ...mutations,
  };
}
