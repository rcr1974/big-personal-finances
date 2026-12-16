import {
  type ChangeEvent,
  type ComponentProps,
  type FocusEvent,
  useId,
  useState,
} from "react";
import {
  formatCentsToEur,
  parseEurInputToCents,
} from "@/shared/formatters/money";
import { Input } from "@/ui/components/ui/input";
import { cn } from "@/ui/lib/utils";

function formatCentsForInput(cents: number | null): string {
  if (cents === null) {
    return "";
  }
  return formatCentsToEur(cents).replace(/\s*€$/, "");
}

export interface MoneyInputProps
  extends Omit<ComponentProps<"input">, "value" | "onChange" | "type"> {
  valueCents: number | null;
  onChangeCents: (cents: number | null) => void;
  allowNegative?: boolean;
  error?: string;
}

export function MoneyInput({
  valueCents,
  onChangeCents,
  allowNegative = false,
  error,
  className,
  id,
  onBlur,
  onFocus,
  ...rest
}: MoneyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() =>
    formatCentsForInput(valueCents),
  );

  const displayedValue = isFocused ? draft : formatCentsForInput(valueCents);

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    setDraft(formatCentsForInput(valueCents));
    onFocus?.(event);
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(false);
    setDraft(formatCentsForInput(valueCents));
    onBlur?.(event);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    let nextRaw = event.target.value;
    if (!allowNegative) {
      nextRaw = nextRaw.replace(/-/g, "");
    }

    setDraft(nextRaw);

    if (nextRaw.trim() === "") {
      onChangeCents(null);
      return;
    }

    const parsed = parseEurInputToCents(nextRaw);
    if (parsed === null) {
      return;
    }

    if (!allowNegative && parsed < 0) {
      return;
    }

    onChangeCents(parsed);
  }

  const hasError = error !== undefined && error.length > 0;

  return (
    <div className="w-full">
      <div className="relative">
        <Input
          {...rest}
          id={inputId}
          type="text"
          inputMode="decimal"
          value={displayedValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          aria-invalid={hasError ? "true" : undefined}
          aria-describedby={hasError ? errorId : undefined}
          className={cn(
            "pr-8 text-right tabular-nums",
            hasError && "border-negative",
            className,
          )}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted"
        >
          €
        </span>
      </div>
      {hasError && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
