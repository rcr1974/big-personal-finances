import { CloudDownload, HelpCircle, Upload } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useState } from "react";
import type { QuantitativeInstrumentRefDto } from "@/shared/contracts/quantitative-analytics.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  formatRiskFreeRateInput,
  parseRiskFreeRateInput,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { cn } from "@/ui/lib/utils";

const RF_PRESETS = [
  { bps: 0, label: "0%" },
  { bps: 200, label: "2%" },
  { bps: 300, label: "3%" },
] as const;

function RiskFreeRateControls({
  riskFreeRateBps,
  onChangeRiskFreeRateBps,
  rfError,
  onRfErrorChange,
}: {
  readonly riskFreeRateBps: number;
  readonly onChangeRiskFreeRateBps: (bps: number) => void;
  readonly rfError: string | null;
  readonly onRfErrorChange: (error: string | null) => void;
}) {
  const rfInputId = useId();
  const [rfDraft, setRfDraft] = useState<string>(() =>
    formatRiskFreeRateInput(riskFreeRateBps),
  );

  useEffect(() => {
    setRfDraft(formatRiskFreeRateInput(riskFreeRateBps));
    onRfErrorChange(null);
  }, [riskFreeRateBps, onRfErrorChange]);

  function commitRfDraft() {
    const parsed = parseRiskFreeRateInput(rfDraft);
    if (!parsed.ok) {
      onRfErrorChange(parsed.error);
      return;
    }
    onRfErrorChange(null);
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
    <div className="flex flex-wrap items-center gap-2.5">
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary"
        title="Tasa libre de riesgo anual usada en Sharpe, Sortino y Alpha (0,00%–20,00%)"
      >
        <span>Tasa libre de riesgo (Rf):</span>
        <HelpCircle aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted" />
      </span>

      <div
        role="group"
        aria-label="Presets de tasa libre de riesgo"
        className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
      >
        {RF_PRESETS.map((preset) => {
          const isActive = riskFreeRateBps === preset.bps;
          return (
            <button
              key={preset.bps}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                onRfErrorChange(null);
                setRfDraft(formatRiskFreeRateInput(preset.bps));
                onChangeRiskFreeRateBps(preset.bps);
              }}
              className={cn(
                "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                isActive
                  ? "bg-brand-soft font-semibold text-brand shadow-card"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <Input
        id={rfInputId}
        type="text"
        inputMode="decimal"
        value={rfDraft}
        onChange={(event) => {
          setRfDraft(event.target.value);
          if (rfError !== null) {
            onRfErrorChange(null);
          }
        }}
        onBlur={commitRfDraft}
        onKeyDown={handleKeyDown}
        aria-label="Tasa libre de riesgo personalizada"
        aria-invalid={rfError !== null ? "true" : undefined}
        className="h-8 w-20 text-right text-xs font-medium tabular-nums"
      />
    </div>
  );
}

export interface QuantitativeToolbarRowProps {
  readonly benchmarkOptions: readonly QuantitativeInstrumentRefDto[];
  readonly activeBenchmarkId: string | null;
  readonly benchmarkName: string | null;
  readonly benchmarkHasMonthlyData: boolean;
  readonly onChangeBenchmarkId: (benchmarkId: string) => void;
  readonly riskFreeRateBps: number;
  readonly onChangeRiskFreeRateBps: (bps: number) => void;
  readonly isLoading: boolean;
  readonly onImportYahoo?: ((instrumentId: string) => void) | undefined;
  readonly onImportCsv?: ((instrumentId: string) => void) | undefined;
}

export function QuantitativeToolbarRow({
  benchmarkOptions,
  activeBenchmarkId,
  benchmarkName,
  benchmarkHasMonthlyData,
  onChangeBenchmarkId,
  riskFreeRateBps,
  onChangeRiskFreeRateBps,
  isLoading,
  onImportYahoo,
  onImportCsv,
}: QuantitativeToolbarRowProps) {
  const benchmarkSelectId = useId();
  const [rfError, setRfError] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="rounded-card border border-border bg-surface px-4 py-2.5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <label
              htmlFor={benchmarkSelectId}
              className="text-xs font-medium text-ink-secondary"
            >
              Benchmark:
            </label>
            <Select
              value={activeBenchmarkId ?? ""}
              onValueChange={onChangeBenchmarkId}
              disabled={isLoading || benchmarkOptions.length === 0}
            >
              <SelectTrigger
                id={benchmarkSelectId}
                className="h-8 w-64 max-w-full text-xs font-medium"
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

          <RiskFreeRateControls
            riskFreeRateBps={riskFreeRateBps}
            onChangeRiskFreeRateBps={onChangeRiskFreeRateBps}
            rfError={rfError}
            onRfErrorChange={setRfError}
          />
        </div>

        {rfError !== null && (
          <p role="alert" className="mt-1.5 text-right text-xs text-negative">
            {rfError}
          </p>
        )}
      </div>

      {!isLoading && !benchmarkHasMonthlyData && activeBenchmarkId !== null && (
        <InlineBanner
          variant="warning"
          title="El benchmark seleccionado no tiene serie mensual suficiente"
          message={`«${benchmarkName ?? "Benchmark"}» necesita al menos 12 meses de datos para calcular Beta, Alpha, R², Captura, bandas de regímenes y episodios de crisis.`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {onImportYahoo !== undefined && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onImportYahoo(activeBenchmarkId)}
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  Importar Yahoo
                </Button>
              )}
              {onImportCsv !== undefined && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onImportCsv(activeBenchmarkId)}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Importar CSV
                </Button>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
