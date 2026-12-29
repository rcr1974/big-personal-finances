import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { StressTestEstimationMode } from "@/shared/contracts/enums.contract";
import type {
  StressTestProxyDefinitionDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { Button } from "@/ui/components/ui/button";
import { AssumptionDiagnosticsCard } from "@/ui/features/stress-test/modals/AssumptionDiagnosticsCard";
import { AssumptionManualFields } from "@/ui/features/stress-test/modals/AssumptionManualFields";
import { AssumptionProxyPreviewCard } from "@/ui/features/stress-test/modals/AssumptionProxyPreviewCard";
import { useStressTestAssumptionForm } from "@/ui/features/stress-test/modals/useStressTestAssumptionForm";
import { cn } from "@/ui/lib/utils";

const MODE_OPTIONS: readonly {
  readonly value: StressTestEstimationMode;
  readonly title: string;
  readonly description: string;
}[] = [
  {
    value: "auto",
    title: "Automático (recomendado)",
    description:
      "Usa Dato real si cumple R² ≥ 30% y ≥ 24 meses; si no, aplica el proxy seleccionado.",
  },
  {
    value: "proxy",
    title: "Proxy de categoría",
    description:
      "Usa siempre una clase de activo de referencia en EUR tanto en sensibilidad como en crisis.",
  },
  {
    value: "manual",
    title: "Estimación manual",
    description:
      "Define tu propia sensibilidad y caída en crisis (ideal para activos ilíquidos o alternativos).",
  },
] as const;

export interface StressTestAssumptionDrawerProps {
  readonly open: boolean;
  readonly vehicle: StressTestVehicleImpactDto | null;
  readonly proxyCatalog: readonly StressTestProxyDefinitionDto[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly onOpenChange: (open: boolean) => void;
}

export function StressTestAssumptionDrawer({
  open,
  vehicle,
  proxyCatalog,
  catalogOptions,
  onOpenChange,
}: StressTestAssumptionDrawerProps) {
  const form = useStressTestAssumptionForm({
    open,
    vehicle,
    proxyCatalog,
    onOpenChange,
  });

  if (vehicle === null) {
    return null;
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={onOpenChange}
      title="Configurar supuestos de estrés"
      contentClassName="max-w-[500px]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!form.canResetDefault}
            onClick={() => void form.handleResetDefault()}
          >
            {form.isResetting ? "Restableciendo..." : "Restablecer por defecto"}
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={form.isBusy}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={form.isBusy}
              onClick={() => void form.handleSubmit()}
            >
              {form.isSaving ? "Guardando..." : "Guardar supuesto"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <AssumptionDiagnosticsCard
          vehicle={vehicle}
          catalogOptions={catalogOptions}
        />

        <fieldset className="space-y-2.5">
          <legend className="text-[13px] font-semibold text-ink-primary">
            Modo de estimación
          </legend>
          <div role="radiogroup" aria-label="Modo de estimación" className="space-y-2">
            {MODE_OPTIONS.map((option) => {
              const isSelected = form.draft.mode === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors duration-150",
                    isSelected
                      ? "border-action bg-brand-soft/45 ring-1 ring-action/20"
                      : "border-border bg-surface hover:bg-surface-hover/50",
                  )}
                >
                  <input
                    type="radio"
                    name="stress-estimation-mode"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => form.setMode(option.value)}
                    className="mt-0.5 h-4 w-4 accent-action"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-[13px] font-semibold text-ink-primary">
                      {option.title}
                    </span>
                    <span className="block text-xs leading-relaxed text-ink-secondary">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <AssumptionProxyPreviewCard
          proxyKey={form.draft.proxyKey}
          proxyCatalog={proxyCatalog}
          selectedProxy={form.selectedProxy}
          error={form.errors.proxyKey}
          isDimmed={form.draft.mode === "manual"}
          onProxyChange={form.setProxyKey}
        />

        <AssumptionManualFields
          isManualMode={form.draft.mode === "manual"}
          manualSensitivityDraft={form.draft.manualSensitivityDraft}
          manualCrisisShockDraft={form.draft.manualCrisisShockDraft}
          notes={form.draft.notes}
          livePreviewText={form.livePreviewText}
          errors={form.errors}
          onSensitivityChange={form.setManualSensitivityDraft}
          onCrisisShockChange={form.setManualCrisisShockDraft}
          onNotesChange={form.setNotes}
        />
      </div>
    </DrawerShell>
  );
}
