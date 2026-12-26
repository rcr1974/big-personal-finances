import { type KeyboardEvent, useEffect, useId, useState } from "react";
import type { QuantitativeInstrumentRefDto } from "@/shared/contracts/quantitative-analytics.contract";
import {
  formatRiskFreeRateInput,
  parseRiskFreeRateInput,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";

export interface DetailQuantitativeControlsProps {
  readonly benchmarkOptions: readonly QuantitativeInstrumentRefDto[];
  readonly activeBenchmarkId: string | null;
  readonly onChangeBenchmarkId: (benchmarkId: string) => void;
  readonly riskFreeRateBps: number;
  readonly onChangeRiskFreeRateBps: (bps: number) => void;
  readonly isLoading: boolean;
}

export function DetailQuantitativeControls({
  benchmarkOptions,
  activeBenchmarkId,
  onChangeBenchmarkId,
  riskFreeRateBps,
  onChangeRiskFreeRateBps,
  isLoading,
}: DetailQuantitativeControlsProps) {
  const benchmarkSelectId = useId();
  const rfInputId = useId();
  const [rfDraft, setRfDraft] = useState<string>(() =>
    formatRiskFreeRateInput(riskFreeRateBps),
  );
  const [rfError, setRfError] = useState<string | null>(null);

  useEffect(() => {
    setRfDraft(formatRiskFreeRateInput(riskFreeRateBps));
    setRfError(null);
  }, [riskFreeRateBps]);

  function commitRfDraft() {
    const parsed = parseRiskFreeRateInput(rfDraft);
    if (!parsed.ok) {
      setRfError(parsed.error);
      return;
    }
    setRfError(null);
    setRfDraft(formatRiskFreeRateInput(parsed.bps));
    if (parsed.bps !== riskFreeRateBps) {
      onChangeRiskFreeRateBps(parsed.bps);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitRfDraft();
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor={benchmarkSelectId}
            className="text-xs font-medium text-ink-secondary"
          >
            Frente a:
          </label>
          <Select
            value={activeBenchmarkId ?? ""}
            onValueChange={onChangeBenchmarkId}
            disabled={isLoading || benchmarkOptions.length === 0}
          >
            <SelectTrigger
              id={benchmarkSelectId}
              className="h-8 w-52 max-w-full text-xs font-medium"
            >
              <SelectValue placeholder="Selecciona benchmark" />
            </SelectTrigger>
            <SelectContent>
              {benchmarkOptions.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <label
            htmlFor={rfInputId}
            className="text-xs font-medium text-ink-secondary"
          >
            Rf:
          </label>
          <Input
            id={rfInputId}
            type="text"
            inputMode="decimal"
            value={rfDraft}
            onChange={(event) => {
              setRfDraft(event.target.value);
              if (rfError !== null) setRfError(null);
            }}
            onBlur={commitRfDraft}
            onKeyDown={handleKeyDown}
            aria-label="Tasa libre de riesgo"
            aria-invalid={rfError !== null ? "true" : undefined}
            className="h-8 w-20 text-right text-xs font-medium tabular-nums"
          />
        </div>
      </div>

      {rfError !== null && (
        <p role="alert" className="text-xs text-negative">
          {rfError}
        </p>
      )}
    </div>
  );
}
