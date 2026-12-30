import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  EvaluateRetirementInput,
  GetRetirementDefaultsResponseDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  useCreateRetirementScenario,
  useDeleteRetirementScenario,
  useRetirementDefaults,
  useRetirementEvaluate,
  useRetirementScenarios,
  useUpdateRetirementScenario,
} from "@/ui/api/retirement.api";
import {
  areScenarioParamsEqual,
  getRetirementErrorMessage,
  scenarioDtoToParams,
  validateScenarioDraft,
} from "@/ui/features/retirement/retirement.helpers";

export type ScenarioDialogMode = "create" | "duplicate";

const EVALUATE_DEBOUNCE_MS = 250;

function pickInitialScenarioA(
  scenarios: readonly RetirementScenarioDto[],
): RetirementScenarioDto | null {
  return scenarios.find((item) => item.isDefault) ?? scenarios[0] ?? null;
}

function pickAlternateScenarioId(
  scenarios: readonly RetirementScenarioDto[],
  excludeId: string | null,
): string | null {
  return scenarios.find((item) => item.id !== excludeId)?.id ?? null;
}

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

interface ScenarioMutationsParams {
  readonly draftA: RetirementScenarioParamsDto | null;
  readonly selectedScenarioAId: string | null;
  readonly selectedScenarioBId: string | null;
  readonly scenarios: readonly RetirementScenarioDto[];
  readonly defaults: GetRetirementDefaultsResponseDto | undefined;
  readonly onSelectA: (
    id: string | null,
    nextDraft: RetirementScenarioParamsDto,
  ) => void;
  readonly onSelectB: (id: string | null) => void;
  readonly onCloseNameDialog: () => void;
  readonly onCloseDeleteDialog: () => void;
  readonly onOpenCreateDialog: () => void;
}

function useScenarioMutations(params: ScenarioMutationsParams) {
  const createMutation = useCreateRetirementScenario();
  const updateMutation = useUpdateRetirementScenario();
  const deleteMutation = useDeleteRetirementScenario();

  async function saveScenarioA(): Promise<void> {
    if (params.draftA === null) return;
    if (params.selectedScenarioAId === null) {
      params.onOpenCreateDialog();
      return;
    }
    try {
      const updated = await updateMutation.mutateAsync({
        id: params.selectedScenarioAId,
        input: params.draftA,
      });
      params.onSelectA(updated.id, scenarioDtoToParams(updated));
      toast.success("Escenario guardado");
    } catch (error) {
      toast.error(
        getRetirementErrorMessage(error, "No se pudo guardar el escenario."),
      );
    }
  }

  async function submitScenarioName(
    name: string,
    mode: ScenarioDialogMode,
  ): Promise<void> {
    const base =
      mode === "duplicate" && params.draftA !== null
        ? params.draftA
        : (params.defaults?.suggestedScenario ?? params.draftA);
    if (base === null) return;
    try {
      const created = await createMutation.mutateAsync({
        ...base,
        name,
        isDefault: params.scenarios.length === 0,
      });
      params.onSelectA(created.id, scenarioDtoToParams(created));
      params.onCloseNameDialog();
      toast.success(`Escenario «${created.name}» creado`);
    } catch (error) {
      toast.error(
        getRetirementErrorMessage(error, "No se pudo crear el escenario."),
      );
    }
  }

  async function confirmDeleteScenarioA(): Promise<void> {
    if (params.selectedScenarioAId === null) return;
    const deletedId = params.selectedScenarioAId;
    try {
      await deleteMutation.mutateAsync(deletedId);
      const remaining = params.scenarios.filter((item) => item.id !== deletedId);
      const nextA = pickInitialScenarioA(remaining);
      if (nextA !== null) {
        params.onSelectA(nextA.id, scenarioDtoToParams(nextA));
      } else if (params.defaults !== undefined) {
        params.onSelectA(null, params.defaults.suggestedScenario);
      }
      if (params.selectedScenarioBId === deletedId) {
        params.onSelectB(pickAlternateScenarioId(remaining, nextA?.id ?? null));
      }
      params.onCloseDeleteDialog();
      toast.success("Escenario eliminado");
    } catch (error) {
      toast.error(
        getRetirementErrorMessage(error, "No se pudo eliminar el escenario."),
      );
    }
  }

  return {
    saveScenarioA,
    submitScenarioName,
    confirmDeleteScenarioA,
    isSaving: updateMutation.isPending || createMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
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
    includeStressTest: false,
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
    () => buildEvaluateInput(debouncedDraftA, scenarioB),
    [debouncedDraftA, scenarioB],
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

  const mutations = useScenarioMutations({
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
    ...handlers,
    ...mutations,
  };
}
