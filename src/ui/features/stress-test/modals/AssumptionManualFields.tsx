import { STRESS_NOTES_MAX_LENGTH } from "@/shared/contracts/stress-test.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Input } from "@/ui/components/ui/input";
import { Textarea } from "@/ui/components/ui/textarea";
import type { AssumptionFieldErrors } from "@/ui/features/stress-test/modals/useStressTestAssumptionForm";
import { cn } from "@/ui/lib/utils";

export interface AssumptionManualFieldsProps {
  readonly isManualMode: boolean;
  readonly manualSensitivityDraft: string;
  readonly manualCrisisShockDraft: string;
  readonly notes: string;
  readonly livePreviewText: string;
  readonly errors: AssumptionFieldErrors;
  readonly onSensitivityChange: (value: string) => void;
  readonly onCrisisShockChange: (value: string) => void;
  readonly onNotesChange: (value: string) => void;
}

export function AssumptionManualFields({
  isManualMode,
  manualSensitivityDraft,
  manualCrisisShockDraft,
  notes,
  livePreviewText,
  errors,
  onSensitivityChange,
  onCrisisShockChange,
  onNotesChange,
}: AssumptionManualFieldsProps) {
  return (
    <section
      aria-label="Campos de estimación manual"
      className="space-y-4 rounded-control border border-border bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink-primary">
          Campos de estimación manual
        </h3>
        <Badge variant={isManualMode ? "brand" : "neutral"}>
          Solo modo manual
        </Badge>
      </div>

      <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2", !isManualMode && "opacity-65")}>
        <div className="space-y-1.5">
          <label
            htmlFor="stress-manual-sensitivity"
            className="block text-xs font-medium text-ink-secondary"
          >
            Sensibilidad a caídas de bolsa (%)
          </label>
          <div className="relative">
            <Input
              id="stress-manual-sensitivity"
              type="text"
              inputMode="decimal"
              disabled={!isManualMode}
              placeholder="50"
              value={manualSensitivityDraft}
              onChange={(event) => onSensitivityChange(event.target.value)}
              aria-invalid={
                errors.manualSensitivity !== undefined ? "true" : undefined
              }
              className="pr-7 text-right tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-muted"
            >
              %
            </span>
          </div>
          {errors.manualSensitivity !== undefined ? (
            <p role="alert" className="text-[11px] text-negative">
              {errors.manualSensitivity}
            </p>
          ) : (
            <p className="text-[11px] text-ink-muted tabular-nums">
              {isManualMode
                ? livePreviewText
                : "Ejemplo: 50% implica -10,0% si bolsa cae -20%"}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="stress-manual-crisis-shock"
            className="block text-xs font-medium text-ink-secondary"
          >
            Caída estimada en crisis histórica (%)
          </label>
          <div className="relative">
            <Input
              id="stress-manual-crisis-shock"
              type="text"
              inputMode="decimal"
              disabled={!isManualMode}
              placeholder="-15,0"
              value={manualCrisisShockDraft}
              onChange={(event) => onCrisisShockChange(event.target.value)}
              aria-invalid={
                errors.manualCrisisShock !== undefined ? "true" : undefined
              }
              className="pr-7 text-right tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-muted"
            >
              %
            </span>
          </div>
          {errors.manualCrisisShock !== undefined ? (
            <p role="alert" className="text-[11px] text-negative">
              {errors.manualCrisisShock}
            </p>
          ) : (
            <p className="text-[11px] text-ink-muted">
              Aplicada en el replay de crisis históricas
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="stress-assumption-notes"
            className="text-xs font-medium text-ink-secondary"
          >
            Notas de este supuesto (opcional)
          </label>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {notes.length}/{STRESS_NOTES_MAX_LENGTH}
          </span>
        </div>
        <Textarea
          id="stress-assumption-notes"
          rows={3}
          maxLength={STRESS_NOTES_MAX_LENGTH + 20}
          placeholder="Ej. Fondo de duración larga sensible a subidas de tipos..."
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          aria-invalid={errors.notes !== undefined ? "true" : undefined}
        />
        {errors.notes !== undefined && (
          <p role="alert" className="text-[11px] text-negative">
            {errors.notes}
          </p>
        )}
      </div>
    </section>
  );
}
