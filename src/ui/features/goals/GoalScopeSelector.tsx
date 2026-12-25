import { InlineBanner } from "@/ui/components/InlineBanner";
import type { GoalScopeOption } from "@/ui/features/goals/goal-modal.helpers";
import { cn } from "@/ui/lib/utils";

export interface GoalScopeSelectorProps {
  fieldLabel: string;
  emptyMessage: string;
  options: readonly GoalScopeOption[];
  selectedIds: readonly string[];
  onToggleId: (id: string) => void;
  catalogError: string | null;
  onRetryCatalog: (() => void) | undefined;
  validationError: string | undefined;
}

export function GoalScopeSelector({
  fieldLabel,
  emptyMessage,
  options,
  selectedIds,
  onToggleId,
  catalogError,
  onRetryCatalog,
  validationError,
}: GoalScopeSelectorProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-medium text-ink-primary">
        {fieldLabel}
      </legend>
      {catalogError !== null && catalogError.length > 0 ? (
        <InlineBanner
          variant="error"
          message={catalogError}
          {...(onRetryCatalog !== undefined ? { onRetry: onRetryCatalog } : {})}
        />
      ) : options.length === 0 ? (
        <p className="rounded-control border border-dashed border-border bg-surface-subtle/40 px-3 py-3 text-xs text-ink-muted">
          {emptyMessage}
        </p>
      ) : (
        <div
          className={cn(
            "max-h-44 space-y-1.5 overflow-y-auto rounded-control border bg-surface p-2",
            validationError !== undefined ? "border-negative" : "border-border",
          )}
        >
          {options.map((option) => {
            const checked = selectedIds.includes(option.id);
            return (
              <label
                key={option.id}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm transition-colors hover:bg-surface-hover",
                  checked &&
                    (option.isOrphan
                      ? "bg-warning-soft/70"
                      : "bg-brand-soft/60"),
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleId(option.id)}
                  className="h-4 w-4 rounded border-border-strong accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate font-medium",
                      option.isOrphan
                        ? "text-warning-text"
                        : "text-ink-primary",
                    )}
                  >
                    {option.label}
                  </span>
                  {option.subtitle !== undefined && (
                    <span className="block truncate text-xs text-ink-muted">
                      {option.subtitle}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}
      {validationError !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {validationError}
        </p>
      )}
    </fieldset>
  );
}
