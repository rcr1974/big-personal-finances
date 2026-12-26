import { type KeyboardEvent, useEffect, useState } from "react";
import {
  formatRiskFreeRateInput,
  parseRiskFreeRateInput,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

export interface RiskFreeRateInputController {
  readonly draft: string;
  readonly error: string | null;
  readonly handleDraftChange: (nextValue: string) => void;
  readonly commitDraft: () => void;
  readonly selectPreset: (bps: number) => void;
  readonly handleKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function useRiskFreeRateInput(
  riskFreeRateBps: number,
  onChangeRiskFreeRateBps: (bps: number) => void,
): RiskFreeRateInputController {
  const [draft, setDraft] = useState<string>(() =>
    formatRiskFreeRateInput(riskFreeRateBps),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(formatRiskFreeRateInput(riskFreeRateBps));
    setError(null);
  }, [riskFreeRateBps]);

  function handleDraftChange(nextValue: string) {
    setDraft(nextValue);
    if (error !== null) {
      setError(null);
    }
  }

  function commitDraft() {
    const parsed = parseRiskFreeRateInput(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setDraft(formatRiskFreeRateInput(parsed.bps));
    if (parsed.bps !== riskFreeRateBps) {
      onChangeRiskFreeRateBps(parsed.bps);
    }
  }

  function selectPreset(bps: number) {
    setError(null);
    setDraft(formatRiskFreeRateInput(bps));
    onChangeRiskFreeRateBps(bps);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
    }
  }

  return {
    draft,
    error,
    handleDraftChange,
    commitDraft,
    selectPreset,
    handleKeyDown,
  };
}
