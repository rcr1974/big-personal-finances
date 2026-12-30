import { useId } from "react";
import type {
  RetirementEventFrequency,
  RetirementEventKind,
} from "@/shared/contracts/enums.contract";
import {
  type CashFlowEventDto,
  RETIREMENT_CURRENT_AGE_MIN,
  RETIREMENT_EVENT_NAME_MAX_LENGTH,
  RETIREMENT_HORIZON_AGE_MAX,
} from "@/shared/contracts/retirement.contract";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Input } from "@/ui/components/ui/input";
import { Switch } from "@/ui/components/ui/switch";
import type { CashFlowEventValidationErrors } from "@/ui/features/retirement/events/event-templates";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface EventFormDraft {
  readonly id: string;
  readonly name: string;
  readonly kind: RetirementEventKind;
  readonly frequency: RetirementEventFrequency;
  readonly templateKey: CashFlowEventDto["templateKey"];
  readonly amountCents: number | null;
  readonly startAgeRaw: string;
  readonly endAgeRaw: string;
  readonly isInflationIndexed: boolean;
}

function SegmentedToggle<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[13px] font-medium text-ink-primary">
        {label}
      </span>
      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={cn(
                "rounded-control border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "border-brand bg-brand-soft text-brand font-semibold"
                  : "border-border bg-surface text-ink-secondary hover:bg-surface-hover",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CashFlowEventFormFields({
  draft,
  errors,
  horizonAge,
  referenceInflationBps,
  onPatch,
}: {
  readonly draft: EventFormDraft;
  readonly errors: CashFlowEventValidationErrors;
  readonly horizonAge: number;
  readonly referenceInflationBps: number;
  readonly onPatch: (patch: Partial<EventFormDraft>) => void;
}) {
  const nameId = useId();
  const amountId = useId();
  const startId = useId();
  const endId = useId();
  const indexedId = useId();

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label
          htmlFor={nameId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Nombre del evento
        </label>
        <Input
          id={nameId}
          value={draft.name}
          maxLength={RETIREMENT_EVENT_NAME_MAX_LENGTH}
          placeholder="Ej.: Convenio Especial SS"
          onChange={(e) => onPatch({ name: e.target.value })}
          aria-invalid={errors.name !== undefined ? "true" : undefined}
        />
        {errors.name !== undefined && (
          <p role="alert" className="text-xs text-negative">
            {errors.name}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SegmentedToggle
          label="Tipo de flujo"
          value={draft.kind}
          options={[
            { value: "income", label: "Ingreso" },
            { value: "expense", label: "Gasto" },
          ]}
          onChange={(kind) => onPatch({ kind })}
        />
        <SegmentedToggle
          label="Frecuencia"
          value={draft.frequency}
          options={[
            { value: "monthly", label: "Mensual" },
            { value: "one_time", label: "Puntual" },
          ]}
          onChange={(frequency) => onPatch({ frequency })}
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={amountId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          {draft.frequency === "monthly"
            ? "Importe mensual"
            : "Importe puntual"}
        </label>
        <MoneyInput
          id={amountId}
          valueCents={draft.amountCents}
          onChangeCents={(amountCents) => onPatch({ amountCents })}
          {...(errors.amountCents !== undefined
            ? { error: errors.amountCents }
            : {})}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label
            htmlFor={startId}
            className="block text-[13px] font-medium text-ink-primary"
          >
            Edad de inicio
          </label>
          <Input
            id={startId}
            type="number"
            min={RETIREMENT_CURRENT_AGE_MIN}
            max={horizonAge}
            value={draft.startAgeRaw}
            onChange={(e) => onPatch({ startAgeRaw: e.target.value })}
            aria-invalid={errors.startAge !== undefined ? "true" : undefined}
            className="text-right tabular-nums"
          />
          {errors.startAge !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.startAge}
            </p>
          )}
        </div>

        {draft.frequency === "monthly" && (
          <div className="space-y-1">
            <label
              htmlFor={endId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Edad de fin
            </label>
            <Input
              id={endId}
              type="number"
              min={RETIREMENT_CURRENT_AGE_MIN}
              max={RETIREMENT_HORIZON_AGE_MAX}
              value={draft.endAgeRaw}
              onChange={(e) => onPatch({ endAgeRaw: e.target.value })}
              aria-invalid={errors.endAge !== undefined ? "true" : undefined}
              className="text-right tabular-nums"
            />
            {errors.endAge !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.endAge}
              </p>
            )}
          </div>
        )}
      </div>

      {draft.frequency === "monthly" && (
        <p className="text-xs text-ink-muted">
          Inclusivo en inicio y exclusivo en fin (ej. de 58 a 65 años = 7 años).
          Si coinciden, se aplica durante 1 año completo.
        </p>
      )}

      <div className="flex items-start justify-between gap-3 rounded-control border border-border bg-surface-subtle/40 p-3">
        <div className="space-y-0.5">
          <label
            htmlFor={indexedId}
            className="text-[13px] font-medium text-ink-primary cursor-pointer"
          >
            Indexado a la inflación (IPC)
          </label>
          <p className="text-xs text-ink-secondary">
            Si lo desactivas, pierde poder adquisitivo al{" "}
            {formatTaxRatePercent(referenceInflationBps)} anual de referencia.
          </p>
        </div>
        <Switch
          id={indexedId}
          checked={draft.isInflationIndexed}
          onCheckedChange={(checked) =>
            onPatch({ isInflationIndexed: checked })
          }
        />
      </div>
    </div>
  );
}
