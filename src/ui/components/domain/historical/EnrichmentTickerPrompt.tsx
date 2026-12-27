import { RefreshCw } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

export interface EnrichmentTickerPromptProps {
  readonly instrumentName: string;
  readonly isin?: string | null | undefined;
  readonly submitLabel: string;
  readonly isSubmitting: boolean;
  readonly onSubmitTicker: (ticker: string) => void;
}

export function EnrichmentTickerPrompt({
  instrumentName,
  isin,
  submitLabel,
  isSubmitting,
  onSubmitTicker,
}: EnrichmentTickerPromptProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [tickerInput, setTickerInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = YahooTickerSchema.safeParse(tickerInput);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ??
          "Introduce un ticker válido de Yahoo Finance (ej. VWCE.DE).",
      );
      return;
    }
    setValidationError(null);
    onSubmitTicker(parsed.data);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-5 w-full max-w-lg space-y-3 text-left"
      noValidate
    >
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Ticker Yahoo Finance
        </label>
        <YahooTickerSearchPopover
          isin={isin}
          name={instrumentName}
          disabled={isSubmitting}
          onSelectTicker={(symbol) => {
            setTickerInput(symbol);
            setValidationError(null);
          }}
        >
          <Input
            id={inputId}
            type="text"
            value={tickerInput}
            onChange={(event) => {
              setTickerInput(event.target.value);
              if (validationError !== null) {
                setValidationError(null);
              }
            }}
            placeholder="Ej. VWCE.DE, IWDA.AS o VHYL.AS"
            aria-invalid={validationError !== null ? "true" : undefined}
            aria-describedby={validationError !== null ? errorId : undefined}
            disabled={isSubmitting}
            className="font-mono text-xs"
          />
        </YahooTickerSearchPopover>
        {validationError !== null && (
          <p id={errorId} role="alert" className="text-xs text-negative">
            {validationError}
          </p>
        )}
      </div>

      <div className="flex justify-center">
        <Button type="submit" disabled={isSubmitting}>
          <RefreshCw
            className={`h-3.5 w-3.5 ${isSubmitting ? "animate-spin" : ""}`}
          />
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
