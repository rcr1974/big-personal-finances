import { Info } from "lucide-react";
import { useId, useState } from "react";
import {
  RETIREMENT_HORIZON_AGE_MAX,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import {
  formatBpsToInput,
  formatCentsToEur,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { Input } from "@/ui/components/ui/input";
import { Switch } from "@/ui/components/ui/switch";
import { RetirementAccordionCard } from "@/ui/features/retirement/RetirementAccordionCard";
import {
  type ScenarioValidationErrors,
  formatTaxRatePercent,
} from "@/ui/features/retirement/retirement.helpers";

export interface AdvancedSettingsAccordionProps {
  readonly draft: RetirementScenarioParamsDto;
  readonly illiquidAssetsCents: number;
  readonly errors: ScenarioValidationErrors;
  readonly onUpdateDraft: (patch: Partial<RetirementScenarioParamsDto>) => void;
}

function PercentBpsInputField({
  label,
  valueBps,
  error,
  onChangeBps,
}: {
  readonly label: string;
  readonly valueBps: number;
  readonly error?: string | undefined;
  readonly onChangeBps: (bps: number) => void;
}) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [isFocused, setIsFocused] = useState(false);
  const [raw, setRaw] = useState(() =>
    formatBpsToInput(valueBps, { showSign: false }),
  );
  const displayed = isFocused
    ? raw
    : formatBpsToInput(valueBps, { showSign: false });

  return (
    <div className="space-y-1">
      <label
        htmlFor={inputId}
        className="block text-[13px] font-medium text-ink-primary"
      >
        {label}
      </label>
      <div className="relative">
        <Input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={displayed}
          onFocus={() => {
            setIsFocused(true);
            setRaw(formatBpsToInput(valueBps, { showSign: false }));
          }}
          onBlur={() => {
            setIsFocused(false);
            setRaw(formatBpsToInput(valueBps, { showSign: false }));
          }}
          onChange={(event) => {
            const next = event.target.value;
            setRaw(next);
            const parsed = parsePercentInputToBps(next);
            if (parsed !== null) {
              onChangeBps(parsed);
            }
          }}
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
  );
}

export function AdvancedSettingsAccordion({
  draft,
  illiquidAssetsCents,
  errors,
  onUpdateDraft,
}: AdvancedSettingsAccordionProps) {
  const [open, setOpen] = useState(false);
  const horizonId = useId();
  const illiquidId = useId();
  const [horizonFocused, setHorizonFocused] = useState(false);
  const [horizonRaw, setHorizonRaw] = useState(String(draft.horizonAge));

  const displayedHorizon = horizonFocused
    ? horizonRaw
    : String(draft.horizonAge);
  const taxLabel = formatTaxRatePercent(draft.withdrawalTaxRateBps);
  const illiquidLabel = draft.includeIlliquidAssets
    ? "Con ilíquidos"
    : "Sin ilíquidos";

  return (
    <RetirementAccordionCard
      title="Ajustes avanzados"
      subtitle={`Horizonte ${draft.horizonAge} años · Retención ${taxLabel} s/ plusvalía · ${illiquidLabel}`}
      open={open}
      onToggle={() => setOpen((prev) => !prev)}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <label
            htmlFor={horizonId}
            className="block text-[13px] font-medium text-ink-primary"
          >
            Edad horizonte de cálculo
          </label>
          <div className="relative">
            <Input
              id={horizonId}
              type="number"
              min={draft.targetRetirementAge + 1}
              max={RETIREMENT_HORIZON_AGE_MAX}
              value={displayedHorizon}
              onFocus={() => {
                setHorizonFocused(true);
                setHorizonRaw(String(draft.horizonAge));
              }}
              onBlur={() => {
                setHorizonFocused(false);
                setHorizonRaw(String(draft.horizonAge));
              }}
              onChange={(event) => {
                const next = event.target.value;
                setHorizonRaw(next);
                const parsed = Number.parseInt(next, 10);
                if (!Number.isNaN(parsed)) {
                  onUpdateDraft({ horizonAge: parsed });
                }
              }}
              aria-invalid={errors.horizonAge !== undefined ? "true" : undefined}
              className="pr-14 text-right tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-muted"
            >
              años
            </span>
          </div>
          {errors.horizonAge !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.horizonAge}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <PercentBpsInputField
            label="Retención fiscal efectiva en rescates"
            valueBps={draft.withdrawalTaxRateBps}
            error={errors.withdrawalTaxRateBps}
            onChangeBps={(withdrawalTaxRateBps) =>
              onUpdateDraft({ withdrawalTaxRateBps })
            }
          />
          <div className="flex items-start gap-2.5 rounded-control border border-action/20 bg-action-soft/50 p-3 text-xs leading-4.5 text-brand">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-action" />
            <p>
              Se aplica solo sobre la fracción de plusvalía acumulada estimada
              (usando el coste base de tu cartera), no sobre el capital ya
              aportado.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 py-1">
          <label
            htmlFor={illiquidId}
            className="text-[13px] font-medium text-ink-primary tabular-nums cursor-pointer"
          >
            Incluir activos ilíquidos (Cubo 4:{" "}
            {formatCentsToEur(illiquidAssetsCents)})
          </label>
          <Switch
            id={illiquidId}
            checked={draft.includeIlliquidAssets}
            onCheckedChange={(includeIlliquidAssets) =>
              onUpdateDraft({ includeIlliquidAssets })
            }
          />
        </div>

        <PercentBpsInputField
          label="Inflación de referencia (solo eventos no indexados)"
          valueBps={draft.referenceInflationBps}
          error={errors.referenceInflationBps}
          onChangeBps={(referenceInflationBps) =>
            onUpdateDraft({ referenceInflationBps })
          }
        />
      </div>
    </RetirementAccordionCard>
  );
}
