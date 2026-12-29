import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { StressTestEpisodeDto } from "@/shared/contracts/stress-test.contract";
import {
  useCreateCustomStressCrisis,
  useUpdateCustomStressCrisis,
} from "@/ui/api/stress-test.api";
import {
  type CustomCrisisDraft,
  type CustomCrisisField,
  type CustomCrisisTouched,
  TOTAL_REQUIRED_CRISIS_FIELDS,
  buildInitialCustomCrisisDraft,
  evaluateCustomCrisisDraft,
} from "@/ui/features/stress-test/modals/custom-crisis-validation";
import { getStressTestErrorMessage } from "@/ui/features/stress-test/stress-test.helpers";

export {
  TOTAL_REQUIRED_CRISIS_FIELDS,
  type CustomCrisisDraft,
  type CustomCrisisField,
  type CustomCrisisValidMap,
} from "@/ui/features/stress-test/modals/custom-crisis-validation";

export interface UseCustomCrisisFormParams {
  readonly open: boolean;
  readonly episode: StressTestEpisodeDto | null;
  readonly maxYearMonth: string;
  readonly onOpenChange: (open: boolean) => void;
}

export function useCustomCrisisForm({
  open,
  episode,
  maxYearMonth,
  onOpenChange,
}: UseCustomCrisisFormParams) {
  const [draft, setDraft] = useState<CustomCrisisDraft>(() =>
    buildInitialCustomCrisisDraft(episode),
  );
  const [touched, setTouched] = useState<CustomCrisisTouched>({});

  const createMutation = useCreateCustomStressCrisis();
  const updateMutation = useUpdateCustomStressCrisis();

  useEffect(() => {
    if (open) {
      setDraft(buildInitialCustomCrisisDraft(episode));
      setTouched({});
    }
  }, [open, episode]);

  const validation = useMemo(
    () => evaluateCustomCrisisDraft(draft, maxYearMonth),
    [draft, maxYearMonth],
  );

  function updateField(field: CustomCrisisField, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  function markTouched(field: CustomCrisisField) {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  function getVisibleError(field: CustomCrisisField): string | undefined {
    if (!touched[field] && draft[field].trim().length === 0) {
      return undefined;
    }
    return validation.errors[field];
  }

  const isEditMode = episode !== null;
  const isSubmitting = createMutation.isPending || updateMutation.isPending;
  const isSubmitEnabled = validation.payload !== null && !isSubmitting;

  async function handleSubmit() {
    if (validation.payload === null) {
      return;
    }

    try {
      if (episode !== null) {
        await updateMutation.mutateAsync({
          id: episode.id,
          input: validation.payload,
        });
        toast.success(`Episodio «${validation.payload.name}» actualizado.`);
      } else {
        await createMutation.mutateAsync(validation.payload);
        toast.success(`Episodio «${validation.payload.name}» creado.`);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getStressTestErrorMessage(
          error,
          "No se pudo guardar el episodio histórico personalizado.",
        ),
      );
    }
  }

  return {
    draft,
    isEditMode,
    isSubmitting,
    isSubmitEnabled,
    completedCount: validation.completedCount,
    remainingCount: TOTAL_REQUIRED_CRISIS_FIELDS - validation.completedCount,
    validFields: validation.validFields,
    updateField,
    markTouched,
    getVisibleError,
    handleSubmit,
  };
}
