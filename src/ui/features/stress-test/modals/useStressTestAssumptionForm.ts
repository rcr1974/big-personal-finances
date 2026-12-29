import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  StressTestEstimationMode,
  StressTestProxyKey,
} from "@/shared/contracts/enums.contract";
import {
  STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  STRESS_CRISIS_DRAWDOWN_MIN_BPS,
  STRESS_MANUAL_SENSITIVITY_MAX_BPS,
  STRESS_MANUAL_SENSITIVITY_MIN_BPS,
  STRESS_NOTES_MAX_LENGTH,
  type StressTestProxyDefinitionDto,
  type StressTestVehicleImpactDto,
  type UpsertStressTestAssumptionInput,
  UpsertStressTestAssumptionInputSchema,
} from "@/shared/contracts/stress-test.contract";
import {
  useDeleteStressTestAssumption,
  useUpsertStressTestAssumption,
} from "@/ui/api/stress-test.api";
import {
  formatBpsForModalInput,
  formatLiveSensitivityPreviewText,
  parseStressPercentToBps,
} from "@/ui/features/stress-test/modals/stress-test-modals.helpers";
import { getStressTestErrorMessage } from "@/ui/features/stress-test/stress-test.helpers";

export interface AssumptionFieldErrors {
  readonly proxyKey?: string;
  readonly manualSensitivity?: string;
  readonly manualCrisisShock?: string;
  readonly notes?: string;
}

export interface UseStressTestAssumptionFormParams {
  readonly open: boolean;
  readonly vehicle: StressTestVehicleImpactDto | null;
  readonly proxyCatalog: readonly StressTestProxyDefinitionDto[];
  readonly onOpenChange: (open: boolean) => void;
}

interface AssumptionDraftState {
  readonly mode: StressTestEstimationMode;
  readonly proxyKey: StressTestProxyKey;
  readonly manualSensitivityDraft: string;
  readonly manualCrisisShockDraft: string;
  readonly notes: string;
}

function buildInitialDraft(
  vehicle: StressTestVehicleImpactDto | null,
): AssumptionDraftState {
  if (vehicle === null) {
    return {
      mode: "auto",
      proxyKey: "equity_global_eur",
      manualSensitivityDraft: "",
      manualCrisisShockDraft: "",
      notes: "",
    };
  }
  const existing = vehicle.assumption;
  return {
    mode: existing?.mode ?? vehicle.assumptionMode,
    proxyKey: existing?.proxyKey ?? vehicle.effectiveProxyKey,
    manualSensitivityDraft:
      existing?.manualSensitivityBps !== undefined &&
      existing.manualSensitivityBps !== null
        ? formatBpsForModalInput(existing.manualSensitivityBps)
        : "",
    manualCrisisShockDraft:
      existing?.manualCrisisShockBps !== undefined &&
      existing.manualCrisisShockBps !== null
        ? formatBpsForModalInput(existing.manualCrisisShockBps, {
            decimals: 1,
          })
        : "",
    notes: existing?.notes ?? "",
  };
}

function validateAndBuildPayload(draft: AssumptionDraftState): {
  readonly payload: UpsertStressTestAssumptionInput | null;
  readonly errors: AssumptionFieldErrors;
} {
  const errors: {
    proxyKey?: string;
    manualSensitivity?: string;
    manualCrisisShock?: string;
    notes?: string;
  } = {};

  if (draft.notes.trim().length > STRESS_NOTES_MAX_LENGTH) {
    errors.notes = `Las notas no pueden superar ${STRESS_NOTES_MAX_LENGTH} caracteres.`;
  }

  let parsedSensitivity: number | null = null;
  let parsedCrisisShock: number | null = null;

  if (draft.mode === "manual") {
    parsedSensitivity = parseStressPercentToBps(draft.manualSensitivityDraft, {
      min: STRESS_MANUAL_SENSITIVITY_MIN_BPS,
      max: STRESS_MANUAL_SENSITIVITY_MAX_BPS,
    });
    if (parsedSensitivity === null) {
      errors.manualSensitivity =
        "Introduce una sensibilidad válida entre -200% y +300% (ej. 50).";
    }

    parsedCrisisShock = parseStressPercentToBps(draft.manualCrisisShockDraft, {
      min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      max: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
    });
    if (parsedCrisisShock === null) {
      errors.manualCrisisShock =
        "Introduce una caída en crisis válida entre -99% y +50% (ej. -15,0).";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { payload: null, errors };
  }

  const trimmedNotes = draft.notes.trim();
  const candidate: UpsertStressTestAssumptionInput = {
    mode: draft.mode,
    proxyKey: draft.proxyKey,
    ...(draft.mode === "manual"
      ? {
          manualSensitivityBps: parsedSensitivity,
          manualCrisisShockBps: parsedCrisisShock,
        }
      : {
          manualSensitivityBps: null,
          manualCrisisShockBps: null,
        }),
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };

  const parsed = UpsertStressTestAssumptionInputSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      payload: null,
      errors: {
        proxyKey: parsed.error.issues[0]?.message ?? "Revisa los campos del supuesto.",
      },
    };
  }

  return { payload: parsed.data, errors: {} };
}

function omitErrorKey(
  errors: AssumptionFieldErrors,
  key: keyof AssumptionFieldErrors,
): AssumptionFieldErrors {
  const { [key]: _removed, ...rest } = errors;
  return rest;
}

function computeLivePreview(rawSensitivityDraft: string): string {
  const parsed = parseStressPercentToBps(rawSensitivityDraft, {
    min: STRESS_MANUAL_SENSITIVITY_MIN_BPS,
    max: STRESS_MANUAL_SENSITIVITY_MAX_BPS,
  });
  return formatLiveSensitivityPreviewText(parsed);
}

async function executeAssumptionReset(params: {
  readonly vehicle: StressTestVehicleImpactDto | null;
  readonly mutateAsync: (vehicleId: string) => Promise<void>;
  readonly onOpenChange: (open: boolean) => void;
}): Promise<void> {
  const { vehicle, mutateAsync, onOpenChange } = params;
  if (vehicle === null || vehicle.assumption === null) return;
  try {
    await mutateAsync(vehicle.vehicleId);
    toast.success(
      `Supuesto de ${vehicle.vehicleName} restablecido al modo automático.`,
    );
    onOpenChange(false);
  } catch (error) {
    toast.error(
      getStressTestErrorMessage(
        error,
        "No se pudo restablecer el supuesto por defecto.",
      ),
    );
  }
}

async function executeAssumptionSubmit(params: {
  readonly vehicle: StressTestVehicleImpactDto | null;
  readonly draft: AssumptionDraftState;
  readonly setErrors: (errors: AssumptionFieldErrors) => void;
  readonly mutateAsync: (vars: {
    readonly vehicleId: string;
    readonly input: UpsertStressTestAssumptionInput;
  }) => Promise<unknown>;
  readonly onOpenChange: (open: boolean) => void;
}): Promise<void> {
  const { vehicle, draft, setErrors, mutateAsync, onOpenChange } = params;
  if (vehicle === null) return;
  const validated = validateAndBuildPayload(draft);
  if (validated.payload === null) {
    setErrors(validated.errors);
    return;
  }
  try {
    await mutateAsync({
      vehicleId: vehicle.vehicleId,
      input: validated.payload,
    });
    toast.success(`Supuesto de estrés guardado para ${vehicle.vehicleName}.`);
    onOpenChange(false);
  } catch (error) {
    toast.error(
      getStressTestErrorMessage(
        error,
        "No se pudo guardar el supuesto de estrés.",
      ),
    );
  }
}

export function useStressTestAssumptionForm({
  open,
  vehicle,
  proxyCatalog,
  onOpenChange,
}: UseStressTestAssumptionFormParams) {
  const [draft, setDraft] = useState<AssumptionDraftState>(() =>
    buildInitialDraft(vehicle),
  );
  const [errors, setErrors] = useState<AssumptionFieldErrors>({});
  const upsertMutation = useUpsertStressTestAssumption();
  const deleteMutation = useDeleteStressTestAssumption();

  useEffect(() => {
    if (open && vehicle !== null) {
      setDraft(buildInitialDraft(vehicle));
      setErrors({});
    }
  }, [open, vehicle]);

  const selectedProxy = useMemo(
    () =>
      proxyCatalog.find((item) => item.proxyKey === draft.proxyKey) ??
      proxyCatalog[0] ??
      null,
    [proxyCatalog, draft.proxyKey],
  );
  const livePreviewText = useMemo(
    () => computeLivePreview(draft.manualSensitivityDraft),
    [draft.manualSensitivityDraft],
  );

  function updateField<K extends keyof AssumptionDraftState>(
    field: K,
    value: AssumptionDraftState[K],
    errorKey?: keyof AssumptionFieldErrors,
  ) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (errorKey !== undefined) {
      setErrors((prev) => omitErrorKey(prev, errorKey));
    }
  }

  const isBusy = upsertMutation.isPending || deleteMutation.isPending;

  return {
    draft,
    errors,
    selectedProxy,
    livePreviewText,
    isSaving: upsertMutation.isPending,
    isResetting: deleteMutation.isPending,
    isBusy,
    canResetDefault: vehicle?.assumption !== null && !isBusy,
    setMode: (mode: StressTestEstimationMode) => {
      setDraft((prev) => ({ ...prev, mode }));
      setErrors({});
    },
    setProxyKey: (proxyKey: StressTestProxyKey) =>
      updateField("proxyKey", proxyKey, "proxyKey"),
    setManualSensitivityDraft: (value: string) =>
      updateField("manualSensitivityDraft", value, "manualSensitivity"),
    setManualCrisisShockDraft: (value: string) =>
      updateField("manualCrisisShockDraft", value, "manualCrisisShock"),
    setNotes: (value: string) => updateField("notes", value, "notes"),
    handleSubmit: () =>
      executeAssumptionSubmit({
        vehicle,
        draft,
        setErrors,
        mutateAsync: upsertMutation.mutateAsync,
        onOpenChange,
      }),
    handleResetDefault: () =>
      executeAssumptionReset({
        vehicle,
        mutateAsync: deleteMutation.mutateAsync,
        onOpenChange,
      }),
  };
}
