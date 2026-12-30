import { useId, useState } from "react";
import type { RetirementMarketProfile } from "@/shared/contracts/enums.contract";
import type { GetRetirementDefaultsResponseDto } from "@/shared/contracts/retirement.contract";
import {
  formatBpsToInput,
  formatBpsToPercent,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { Input } from "@/ui/components/ui/input";
import { formatReturnSourceHint } from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface MarketProfileSelectorProps {
  readonly presets: GetRetirementDefaultsResponseDto["presets"];
  readonly defaultReturnSource: GetRetirementDefaultsResponseDto["returnSource"];
  readonly marketProfile: RetirementMarketProfile;
  readonly customRealReturnBps: number | null;
  readonly error?: string | undefined;
  readonly onSelectPreset: (profile: "prudent" | "base" | "optimistic") => void;
  readonly onEnableCustom: (initialBps: number) => void;
  readonly onChangeCustomBps: (bps: number | null) => void;
}

const PRESET_OPTIONS = [
  { key: "prudent", label: "Prudente" },
  { key: "base", label: "Base" },
  { key: "optimistic", label: "Optimista" },
] as const;

export function MarketProfileSelector({
  presets,
  defaultReturnSource,
  marketProfile,
  customRealReturnBps,
  error,
  onSelectPreset,
  onEnableCustom,
  onChangeCustomBps,
}: MarketProfileSelectorProps) {
  const customInputId = useId();
  const errorId = `${customInputId}-error`;
  const [isFocused, setIsFocused] = useState(false);
  const [rawCustom, setRawCustom] = useState<string>("");

  const isCustom = marketProfile === "custom";
  const hintSource = isCustom ? "manual_override" : defaultReturnSource;
  const displayedCustom = isFocused
    ? rawCustom
    : formatBpsToInput(customRealReturnBps, { showSign: false });

  function handleToggleManual() {
    if (isCustom) {
      setIsFocused(false);
      onSelectPreset("base");
      return;
    }
    const seedBps = presets.base.realReturnBps;
    setIsFocused(false);
    onEnableCustom(seedBps);
  }

  function handleCustomFocus() {
    setRawCustom(formatBpsToInput(customRealReturnBps, { showSign: false }));
    setIsFocused(true);
  }

  function handleCustomBlur() {
    setIsFocused(false);
  }

  function handleCustomChange(nextRaw: string) {
    setRawCustom(nextRaw);
    if (nextRaw.trim().length === 0) {
      onChangeCustomBps(null);
      return;
    }
    const parsed = parsePercentInputToBps(nextRaw);
    if (parsed !== null) {
      onChangeCustomBps(parsed);
    }
  }

  return (
    <div className="space-y-2">
      <span className="block text-[13px] font-medium text-ink-primary">
        Perfil de rentabilidad real
      </span>

      <div className="grid grid-cols-3 gap-2">
        {PRESET_OPTIONS.map((option) => {
          const preset = presets[option.key];
          const isSelected = marketProfile === option.key;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectPreset(option.key)}
              className={cn(
                "rounded-control border px-2.5 py-2 text-xs font-medium transition-colors tabular-nums cursor-pointer",
                isSelected
                  ? "border-brand bg-brand-soft text-brand font-semibold"
                  : "border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
              )}
            >
              {option.label} ·{" "}
              {formatBpsToPercent(preset.realReturnBps, { decimals: 1 })}
            </button>
          );
        })}
      </div>

      {isCustom && (
        <div className="space-y-1 pt-1">
          <label
            htmlFor={customInputId}
            className="block text-xs font-medium text-ink-secondary"
          >
            Rentabilidad real anual manual (-5,0% a 15,0%)
          </label>
          <div className="relative">
            <Input
              id={customInputId}
              type="text"
              inputMode="decimal"
              value={displayedCustom}
              onFocus={handleCustomFocus}
              onBlur={handleCustomBlur}
              onChange={(event) => handleCustomChange(event.target.value)}
              aria-invalid={error !== undefined ? "true" : undefined}
              aria-describedby={error !== undefined ? errorId : undefined}
              className="pr-8 text-right tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted"
            >
              %
            </span>
          </div>
          {error !== undefined && (
            <p id={errorId} role="alert" className="text-xs text-negative">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-ink-muted">{formatReturnSourceHint(hintSource)}</span>
        <button
          type="button"
          onClick={handleToggleManual}
          className="shrink-0 font-medium text-action hover:underline cursor-pointer"
        >
          {isCustom ? "Usar cubos" : "Ajuste manual"}
        </button>
      </div>
    </div>
  );
}
