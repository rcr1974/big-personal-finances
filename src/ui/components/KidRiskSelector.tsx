import type { KidRiskLevel } from "@/shared/contracts/buckets.contract";
import { cn } from "@/ui/lib/utils";

const KID_LEVELS: readonly KidRiskLevel[] = [0, 1, 2, 3, 4, 5, 6, 7];

const KID_LEVEL_TITLES: Readonly<Record<KidRiskLevel, string>> = {
  0: "KID 0 — Liquidez / efectivo sin riesgo de mercado",
  1: "KID 1 — Riesgo muy bajo (escala PRIIPs)",
  2: "KID 2 — Riesgo bajo (escala PRIIPs)",
  3: "KID 3 — Riesgo medio-bajo (escala PRIIPs)",
  4: "KID 4 — Riesgo medio (escala PRIIPs)",
  5: "KID 5 — Riesgo medio-alto (escala PRIIPs)",
  6: "KID 6 — Riesgo alto (escala PRIIPs)",
  7: "KID 7 — Riesgo muy alto (escala PRIIPs)",
};

export interface KidRiskSelectorProps {
  value: KidRiskLevel | null;
  onChange: (value: KidRiskLevel | null) => void;
  allowClear?: boolean;
  showClearButton?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  id?: string;
  ariaLabel?: string;
  error?: string;
  className?: string;
}

export function KidRiskSelector({
  value,
  onChange,
  allowClear = true,
  showClearButton = false,
  disabled = false,
  size = "md",
  id,
  ariaLabel = "Nivel de riesgo KID (0 a 7)",
  error,
  className,
}: KidRiskSelectorProps) {
  function handleSelect(level: KidRiskLevel) {
    if (disabled) {
      return;
    }
    if (value === level) {
      if (allowClear) {
        onChange(null);
      }
      return;
    }
    onChange(level);
  }

  const sizeClass =
    size === "sm" ? "h-7 w-7 text-xs" : "h-8 w-8 text-[13px]";

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div
          id={id}
          role="group"
          aria-label={ariaLabel}
          className="inline-flex items-center gap-1"
        >
          {KID_LEVELS.map((level) => {
            const isSelected = value === level;
            return (
              <button
                key={level}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                title={KID_LEVEL_TITLES[level]}
                onClick={() => handleSelect(level)}
                className={cn(
                  "inline-flex items-center justify-center rounded-sm border font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
                  sizeClass,
                  isSelected
                    ? "border-brand bg-brand text-white"
                    : "border-border bg-canvas text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                )}
              >
                {level}
              </button>
            );
          })}
        </div>

        {showClearButton && allowClear && value !== null && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="text-xs font-medium text-ink-muted underline-offset-2 transition-colors hover:text-ink-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            Limpiar
          </button>
        )}
      </div>

      {error !== undefined && error.length > 0 && (
        <p role="alert" className="text-xs text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
