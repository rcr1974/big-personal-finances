import { Loader2, Pencil } from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent,
  useRef,
  useState,
} from "react";
import {
  formatCentsToEur,
  parseEurInputToCents,
} from "@/shared/formatters/money";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { cn } from "@/ui/lib/utils";

export type InlineMoneyCellTone = "default" | "positive" | "negative";

export interface InlineMoneyCellProps {
  valueCents: number;
  onSave: (nextCents: number) => Promise<void> | void;
  allowNegative?: boolean;
  isSaving?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  tone?: InlineMoneyCellTone;
  className?: string;
}

export function InlineMoneyCell({
  valueCents,
  onSave,
  allowNegative = false,
  isSaving = false,
  disabled = false,
  ariaLabel,
  tone = "default",
  className,
}: InlineMoneyCellProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftCents, setDraftCents] = useState<number | null>(valueCents);
  const [validationError, setValidationError] = useState<string | null>(null);
  const skipBlurRef = useRef(false);

  function startEditing() {
    if (disabled || isSaving) {
      return;
    }
    skipBlurRef.current = false;
    setDraftCents(valueCents);
    setValidationError(null);
    setIsEditing(true);
  }

  function cancelEditing() {
    skipBlurRef.current = true;
    setIsEditing(false);
    setDraftCents(valueCents);
    setValidationError(null);
  }

  function commitRawValue(rawValue: string) {
    const parsed = parseEurInputToCents(rawValue);
    if (parsed === null) {
      setValidationError("Introduce un importe válido");
      return;
    }

    if (!allowNegative && parsed < 0) {
      setValidationError("El importe no puede ser negativo");
      return;
    }

    skipBlurRef.current = true;
    setValidationError(null);
    setIsEditing(false);

    if (parsed !== valueCents) {
      void onSave(parsed);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitRawValue(event.currentTarget.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelEditing();
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    commitRawValue(event.currentTarget.value);
  }

  if (isEditing) {
    return (
      <div className={cn("ml-auto w-32", className)}>
        <MoneyInput
          autoFocus
          aria-label={ariaLabel}
          valueCents={draftCents}
          onChangeCents={(next) => {
            setDraftCents(next);
            if (validationError !== null) {
              setValidationError(null);
            }
          }}
          allowNegative={allowNegative}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          className="h-8 text-[13px]"
          {...(validationError !== null ? { error: validationError } : {})}
        />
      </div>
    );
  }

  const toneClass =
    valueCents === 0
      ? "text-ink-muted"
      : tone === "positive"
        ? "text-positive-text font-medium"
        : tone === "negative"
          ? "text-negative font-medium"
          : "text-ink-primary";

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled || isSaving}
      onClick={startEditing}
      className={cn(
        "group inline-flex min-w-[104px] items-center justify-end gap-1.5 rounded-control border border-transparent px-2.5 py-1 text-right text-sm tabular-nums transition-colors duration-150",
        "hover:border-border hover:bg-surface-subtle/60 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-soft",
        "disabled:cursor-not-allowed disabled:opacity-60",
        toneClass,
        className,
      )}
    >
      {isSaving ? (
        <Loader2
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted"
        />
      ) : (
        <Pencil
          aria-hidden="true"
          className="h-3 w-3 shrink-0 text-ink-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      )}
      <span>{formatCentsToEur(valueCents)}</span>
    </button>
  );
}
