import { Check } from "lucide-react";
import {
  WIZARD_STEPS,
  type WizardStep,
} from "@/ui/features/monthly-close/utils";
import { cn } from "@/ui/lib/utils";

export interface MonthlyCloseStepperProps {
  currentStep: WizardStep;
  maxVisitedStep: WizardStep;
  onStepSelect: (step: WizardStep) => void;
  disabled?: boolean;
}

export function MonthlyCloseStepper({
  currentStep,
  maxVisitedStep,
  onStepSelect,
  disabled = false,
}: MonthlyCloseStepperProps) {
  return (
    <nav
      aria-label="Pasos del cierre mensual"
      className="rounded-card border border-border bg-surface px-4 py-3.5 shadow-card sm:px-6"
    >
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {WIZARD_STEPS.map((item) => {
          const isCurrent = item.step === currentStep;
          const isCompleted = item.step < currentStep;
          const isReachable = item.step <= maxVisitedStep;
          const isButtonDisabled = disabled || !isReachable;

          const statusLabel = isCompleted
            ? `Paso ${item.step} · Completado`
            : isCurrent
              ? `Paso ${item.step} · En curso`
              : `Paso ${item.step}`;

          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                disabled={isButtonDisabled}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => {
                  if (!isButtonDisabled) {
                    onStepSelect(item.step);
                  }
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-left transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-soft",
                  isReachable && !disabled
                    ? "cursor-pointer hover:bg-surface-subtle/60"
                    : "cursor-not-allowed opacity-65",
                  isCurrent && "bg-brand-soft/40",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors",
                    isCompleted && "bg-positive-soft text-positive-text",
                    isCurrent && "bg-brand text-white shadow-card",
                    !isCompleted &&
                      !isCurrent &&
                      "bg-surface-subtle text-ink-muted",
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.step}
                </span>

                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-[11px] font-semibold tracking-[0.02em]",
                      isCompleted && "text-positive-text",
                      isCurrent && "text-action",
                      !isCompleted && !isCurrent && "text-ink-muted",
                    )}
                  >
                    {statusLabel}
                  </span>
                  <span
                    className={cn(
                      "block truncate text-[13px]",
                      isCurrent
                        ? "font-semibold text-ink-primary"
                        : isCompleted
                          ? "font-medium text-ink-primary"
                          : "font-normal text-ink-secondary",
                    )}
                  >
                    {item.title}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
