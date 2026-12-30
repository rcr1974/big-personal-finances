import { useId, useState } from "react";
import type {
  GetRetirementDefaultsResponseDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Input } from "@/ui/components/ui/input";
import { MarketProfileSelector } from "@/ui/features/retirement/MarketProfileSelector";
import type { ScenarioValidationErrors } from "@/ui/features/retirement/retirement.helpers";

export interface CoreParametersCardProps {
  readonly draft: RetirementScenarioParamsDto;
  readonly defaults: GetRetirementDefaultsResponseDto;
  readonly errors: ScenarioValidationErrors;
  readonly onUpdateDraft: (patch: Partial<RetirementScenarioParamsDto>) => void;
  readonly onOpenPensionConverter: () => void;
}

interface AgeNumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly error?: string | undefined;
  readonly onChangeValue: (age: number) => void;
}

function AgeNumberField({
  label,
  value,
  min,
  max,
  error,
  onChangeValue,
}: AgeNumberFieldProps) {
  const inputId = useId();
  const [isFocused, setIsFocused] = useState(false);
  const [raw, setRaw] = useState(String(value));
  const displayed = isFocused ? raw : String(value);

  return (
    <div className="space-y-1">
      <label
        htmlFor={inputId}
        className="block text-[13px] font-medium text-ink-primary"
      >
        {label}
      </label>
      <Input
        id={inputId}
        type="number"
        min={min}
        max={max}
        value={displayed}
        onFocus={() => {
          setIsFocused(true);
          setRaw(String(value));
        }}
        onBlur={() => {
          setIsFocused(false);
          setRaw(String(value));
        }}
        onChange={(event) => {
          const next = event.target.value;
          setRaw(next);
          const parsed = Number.parseInt(next, 10);
          if (!Number.isNaN(parsed)) {
            onChangeValue(parsed);
          }
        }}
        aria-invalid={error !== undefined ? "true" : undefined}
        className="text-right tabular-nums"
      />
      {error !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {error}
        </p>
      )}
    </div>
  );
}

export function CoreParametersCard({
  draft,
  defaults,
  errors,
  onUpdateDraft,
  onOpenPensionConverter,
}: CoreParametersCardProps) {
  const expenseId = useId();
  const contributionId = useId();
  const pensionId = useId();

  return (
    <section className="rounded-card border border-border bg-surface p-5 shadow-card space-y-4">
      <h2 className="font-display text-base font-semibold text-ink-primary">
        Parámetros del plan
      </h2>

      {/* 1. Edad actual y edad objetivo de retiro */}
      <div className="grid grid-cols-2 gap-3">
        <AgeNumberField
          label="Edad actual"
          value={draft.currentAge}
          min={18}
          max={90}
          error={errors.currentAge}
          onChangeValue={(currentAge) => onUpdateDraft({ currentAge })}
        />
        <AgeNumberField
          label="Edad objetivo de retiro"
          value={draft.targetRetirementAge}
          min={18}
          max={95}
          error={errors.targetRetirementAge}
          onChangeValue={(targetRetirementAge) =>
            onUpdateDraft({ targetRetirementAge })
          }
        />
      </div>

      {/* 2. Gasto mensual neto en retiro */}
      <div className="space-y-1">
        <label
          htmlFor={expenseId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Gasto mensual neto en retiro
        </label>
        <MoneyInput
          id={expenseId}
          valueCents={draft.monthlyRetirementExpenseCents}
          onChangeCents={(cents) =>
            onUpdateDraft({ monthlyRetirementExpenseCents: cents ?? 0 })
          }
          {...(errors.monthlyRetirementExpenseCents !== undefined
            ? { error: errors.monthlyRetirementExpenseCents }
            : {})}
        />
        <p className="text-xs text-ink-muted">En euros de hoy, neto</p>
      </div>

      {/* 3. Aportación mensual hasta el retiro */}
      <div className="space-y-1">
        <label
          htmlFor={contributionId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Aportación mensual hasta el retiro
        </label>
        <MoneyInput
          id={contributionId}
          valueCents={draft.monthlyContributionCents}
          onChangeCents={(cents) =>
            onUpdateDraft({ monthlyContributionCents: cents ?? 0 })
          }
          {...(errors.monthlyContributionCents !== undefined
            ? { error: errors.monthlyContributionCents }
            : {})}
        />
      </div>

      {/* 4. Pensión pública neta (12 pagas) + Edad inicio + enlace conversor */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-8 space-y-1">
            <label
              htmlFor={pensionId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Pensión pública neta (12 pagas)
            </label>
            <MoneyInput
              id={pensionId}
              valueCents={draft.publicPensionMonthlyNetCents}
              onChangeCents={(cents) =>
                onUpdateDraft({ publicPensionMonthlyNetCents: cents ?? 0 })
              }
              {...(errors.publicPensionMonthlyNetCents !== undefined
                ? { error: errors.publicPensionMonthlyNetCents }
                : {})}
            />
          </div>
          <div className="col-span-4">
            <AgeNumberField
              label="Edad inicio"
              value={draft.publicPensionStartAge}
              min={55}
              max={80}
              error={errors.publicPensionStartAge}
              onChangeValue={(publicPensionStartAge) =>
                onUpdateDraft({ publicPensionStartAge })
              }
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPensionConverter}
          className="text-xs font-medium text-action hover:underline cursor-pointer"
        >
          Convertir desde 14 pagas brutas →
        </button>
      </div>

      {/* 5. Perfil de rentabilidad real */}
      <MarketProfileSelector
        presets={defaults.presets}
        defaultReturnSource={defaults.returnSource}
        marketProfile={draft.marketProfile}
        customRealReturnBps={draft.customRealReturnBps}
        error={errors.customRealReturnBps}
        onSelectPreset={(profile) =>
          onUpdateDraft({ marketProfile: profile, customRealReturnBps: null })
        }
        onEnableCustom={(initialBps) =>
          onUpdateDraft({
            marketProfile: "custom",
            customRealReturnBps: initialBps,
          })
        }
        onChangeCustomBps={(bps) =>
          onUpdateDraft({ customRealReturnBps: bps })
        }
      />
    </section>
  );
}
