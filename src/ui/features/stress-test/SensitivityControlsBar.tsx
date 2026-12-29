import { RotateCcw } from "lucide-react";
import type { StressTestRunwayDto } from "@/shared/contracts/stress-test.contract";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  SENSITIVITY_SHOCK_PRESETS,
  getExpenseHelperText,
} from "@/ui/features/stress-test/stress-test.helpers";
import { cn } from "@/ui/lib/utils";

export interface SensitivityControlsBarProps {
  readonly shockBps: number;
  readonly customShockDraft: string;
  readonly customShockError: string | null;
  readonly customMonthlyExpenseCents: number | null;
  readonly customExpenseError: string | null;
  readonly runway: StressTestRunwayDto;
  readonly onSelectPresetShock: (shockBps: number) => void;
  readonly onCustomShockChange: (raw: string) => void;
  readonly onExpenseChange: (cents: number | null) => void;
  readonly onResetExpense: () => void;
}

export function SensitivityControlsBar({
  shockBps,
  customShockDraft,
  customShockError,
  customMonthlyExpenseCents,
  customExpenseError,
  runway,
  onSelectPresetShock,
  onCustomShockChange,
  onExpenseChange,
  onResetExpense,
}: SensitivityControlsBarProps) {
  const isCustomDraftActive = customShockDraft.trim().length > 0;
  const displayedExpenseCents =
    customMonthlyExpenseCents ??
    (runway.effectiveMonthlyExpenseCents > 0
      ? runway.effectiveMonthlyExpenseCents
      : null);
  const canResetExpense =
    customMonthlyExpenseCents !== null || customExpenseError !== null;
  const helperText = getExpenseHelperText(
    runway,
    customMonthlyExpenseCents !== null,
  );

  return (
    <section
      aria-label="Controles de escenario de sensibilidad"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card lg:flex-row lg:items-start lg:justify-between"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-medium text-ink-secondary">
            Caída simulada de MSCI World (EUR):
          </span>
          <div
            role="group"
            aria-label="Escenarios predefinidos de caída"
            className="inline-flex items-center gap-1.5"
          >
            {SENSITIVITY_SHOCK_PRESETS.map((preset) => {
              const isSelected =
                !isCustomDraftActive && shockBps === preset.shockBps;
              return (
                <button
                  key={preset.shockBps}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectPresetShock(preset.shockBps)}
                  className={cn(
                    "cursor-pointer rounded-control border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                    isSelected
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="relative w-24">
            <Input
              type="text"
              inputMode="decimal"
              aria-label="Caída personalizada de MSCI World (%)"
              placeholder="-25"
              value={customShockDraft}
              onChange={(event) => onCustomShockChange(event.target.value)}
              aria-invalid={customShockError !== null ? "true" : undefined}
              className={cn(
                "h-8 pr-7 text-right text-xs tabular-nums",
                customShockError !== null && "border-negative",
              )}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-muted"
            >
              %
            </span>
          </div>
        </div>
        {customShockError !== null && (
          <p role="alert" className="text-xs text-negative">
            {customShockError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-2.5">
        <label
          htmlFor="stress-monthly-expense"
          className="pt-2 text-[13px] font-medium text-ink-secondary"
        >
          Gasto mensual de referencia (colchón):
        </label>
        <div className="w-40">
          <MoneyInput
            id="stress-monthly-expense"
            aria-label="Gasto mensual de referencia (colchón)"
            valueCents={displayedExpenseCents}
            onChangeCents={onExpenseChange}
            {...(customExpenseError !== null ? { error: customExpenseError } : {})}
            className="h-8 text-xs"
          />
          <p className="mt-1 text-right text-[11px] text-ink-muted tabular-nums">
            {helperText}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canResetExpense}
          onClick={onResetExpense}
          className="h-8"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restablecer
        </Button>
      </div>
    </section>
  );
}
