import { useId } from "react";
import type { QuantitativeInstrumentRefDto } from "@/shared/contracts/quantitative-analytics.contract";
import { useRiskFreeRateInput } from "@/ui/components/domain/historical/quantitative/useRiskFreeRateInput";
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
  const rf = useRiskFreeRateInput(riskFreeRateBps, onChangeRiskFreeRateBps);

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
            value={rf.draft}
            onChange={(event) => rf.handleDraftChange(event.target.value)}
            onBlur={rf.commitDraft}
            onKeyDown={rf.handleKeyDown}
            aria-label="Tasa libre de riesgo"
            aria-invalid={rf.error !== null ? "true" : undefined}
            className="h-8 w-20 text-right text-xs font-medium tabular-nums"
          />
        </div>
      </div>

      {rf.error !== null && (
        <p role="alert" className="text-xs text-negative">
          {rf.error}
        </p>
      )}
    </div>
  );
}
