import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

export interface InformativePositionSectionProps {
  idPrefix: string;
  title: string;
  unitsLabel: string;
  priceLabel: string;
  applyButtonLabel: string;
  isOpen: boolean;
  onToggle: () => void;
  unitsRegisterProps: UseFormRegisterReturn;
  unitsError?: string | undefined;
  unitPriceValue: number | null;
  onUnitPriceChange: (cents: number | null) => void;
  onUnitPriceBlur: () => void;
  unitPriceError?: string | undefined;
  canApply: boolean;
  isSubmitting: boolean;
  onApply: () => void;
}

export function InformativePositionSection({
  idPrefix,
  title,
  unitsLabel,
  priceLabel,
  applyButtonLabel,
  isOpen,
  onToggle,
  unitsRegisterProps,
  unitsError,
  unitPriceValue,
  onUnitPriceChange,
  onUnitPriceBlur,
  unitPriceError,
  canApply,
  isSubmitting,
  onApply,
}: InformativePositionSectionProps) {
  const unitsId = `${idPrefix}-info-units`;
  const unitsErrorId = `${unitsId}-error`;
  const priceId = `${idPrefix}-info-unit-price`;

  return (
    <div className="rounded-card border border-border bg-surface-subtle/30 p-4">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
      >
        <span className="text-[13px] font-semibold text-ink-primary">
          {title}
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-ink-muted" />
        ) : (
          <ChevronDown className="h-4 w-4 text-ink-muted" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor={unitsId}
                className="block text-xs font-medium text-ink-secondary"
              >
                {unitsLabel}
              </label>
              <Input
                id={unitsId}
                type="text"
                inputMode="decimal"
                placeholder="Ej. 312,50"
                className="tabular-nums"
                aria-invalid={unitsError !== undefined ? "true" : undefined}
                aria-describedby={
                  unitsError !== undefined ? unitsErrorId : undefined
                }
                {...unitsRegisterProps}
              />
              {unitsError !== undefined && (
                <p
                  id={unitsErrorId}
                  role="alert"
                  className="text-xs text-negative"
                >
                  {unitsError}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={priceId}
                className="block text-xs font-medium text-ink-secondary"
              >
                {priceLabel}
              </label>
              <MoneyInput
                id={priceId}
                valueCents={unitPriceValue}
                onChangeCents={onUnitPriceChange}
                onBlur={onUnitPriceBlur}
                allowNegative={false}
                placeholder="0,00"
                {...(unitPriceError !== undefined
                  ? { error: unitPriceError }
                  : {})}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto px-0 py-0.5 text-xs font-medium"
              disabled={!canApply || isSubmitting}
              onClick={onApply}
            >
              <Calculator className="h-3.5 w-3.5" />
              {applyButtonLabel}
            </Button>
            <span className="text-[11px] text-ink-muted">
              Solo informativo; nunca recalcula el valor automáticamente.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
