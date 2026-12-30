import { toast } from "sonner";
import type {
  GetRetirementDefaultsResponseDto,
  RetirementScenarioDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  useCreateRetirementScenario,
  useDeleteRetirementScenario,
  useUpdateRetirementScenario,
} from "@/ui/api/retirement.api";
import {
  getRetirementErrorMessage,
  scenarioDtoToParams,
} from "@/ui/features/retirement/retirement.helpers";

export type ScenarioDialogMode = "create" | "duplicate" | "save_draft";

export function pickInitialScenarioA(
  scenarios: readonly RetirementScenarioDto[],
): RetirementScenarioDto | null {
  return scenarios.find((item) => item.isDefault) ?? scenarios[0] ?? null;
}

export function pickAlternateScenarioId(
  scenarios: readonly RetirementScenarioDto[],
  excludeId: string | null,
): string | null {
  return scenarios.find((item) => item.id !== excludeId)?.id ?? null;
}

export interface ScenarioMutationsParams {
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
  readonly onOpenSaveDraftDialog: () => void;
}

export function useRetirementMutations(params: ScenarioMutationsParams) {
  const createMutation = useCreateRetirementScenario();
  const updateMutation = useUpdateRetirementScenario();
  const deleteMutation = useDeleteRetirementScenario();

  async function saveScenarioA(): Promise<void> {
    if (params.draftA === null) return;
    if (params.selectedScenarioAId === null) {
      params.onOpenSaveDraftDialog();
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
      (mode === "duplicate" || mode === "save_draft") && params.draftA !== null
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
