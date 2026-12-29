import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { StressTestEpisodeDto } from "@/shared/contracts/stress-test.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { CustomCrisisFormFields } from "@/ui/features/stress-test/modals/CustomCrisisFormFields";
import { CustomCrisisGuidePanel } from "@/ui/features/stress-test/modals/CustomCrisisGuidePanel";
import {
  TOTAL_REQUIRED_CRISIS_FIELDS,
  useCustomCrisisForm,
} from "@/ui/features/stress-test/modals/useCustomCrisisForm";

export interface CustomCrisisDialogProps {
  readonly open: boolean;
  readonly episode: StressTestEpisodeDto | null;
  readonly maxYearMonth: string;
  readonly onOpenChange: (open: boolean) => void;
}

function buildPendingFooterMessage(remainingCount: number): string {
  if (remainingCount === 0) {
    return "Los 10 datos obligatorios están completos y validados.";
  }
  if (remainingCount === 1) {
    return "Completa el campo obligatorio pendiente para poder guardar el episodio.";
  }
  return `Completa los ${remainingCount} campos obligatorios pendientes para poder guardar el episodio.`;
}

export function CustomCrisisDialog({
  open,
  episode,
  maxYearMonth,
  onOpenChange,
}: CustomCrisisDialogProps) {
  const form = useCustomCrisisForm({
    open,
    episode,
    maxYearMonth,
    onOpenChange,
  });

  const isComplete = form.completedCount === TOTAL_REQUIRED_CRISIS_FIELDS;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-surface px-6 py-4 pr-12">
          <div className="space-y-1">
            <DialogTitle>
              {form.isEditMode
                ? "Editar episodio histórico de crisis"
                : "Añadir episodio histórico de crisis"}
            </DialogTitle>
            <DialogDescription>
              Todos los datos son obligatorios para garantizar simulaciones
              consistentes en toda tu cartera.
            </DialogDescription>
          </div>
          <Badge
            variant={isComplete ? "positive" : "warning"}
            className="gap-1.5 px-2.5 py-1 text-xs tabular-nums"
          >
            {isComplete ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-warning"
              />
            )}
            <span>
              {form.completedCount} de {TOTAL_REQUIRED_CRISIS_FIELDS} datos
              obligatorios completos
            </span>
          </Badge>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[280px_1fr]">
          <CustomCrisisGuidePanel />
          <CustomCrisisFormFields
            draft={form.draft}
            validFields={form.validFields}
            getVisibleError={form.getVisibleError}
            onChange={form.updateField}
            onBlur={form.markTouched}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs">
            {isComplete ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-positive"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
            )}
            <span
              className={
                isComplete
                  ? "font-medium text-positive-ink"
                  : "font-medium text-warning-ink"
              }
            >
              {buildPendingFooterMessage(form.remainingCount)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={form.isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={!form.isSubmitEnabled}
              onClick={() => void form.handleSubmit()}
            >
              {form.isSubmitting ? "Guardando..." : "Guardar episodio"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
