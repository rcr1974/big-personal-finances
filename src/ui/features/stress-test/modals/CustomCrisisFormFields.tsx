import { CheckCircle2 } from "lucide-react";
import { STRESS_NOTES_MAX_LENGTH } from "@/shared/contracts/stress-test.contract";
import { Input } from "@/ui/components/ui/input";
import { Textarea } from "@/ui/components/ui/textarea";
import type {
  CustomCrisisDraft,
  CustomCrisisField,
  CustomCrisisValidMap,
} from "@/ui/features/stress-test/modals/useCustomCrisisForm";
import { cn } from "@/ui/lib/utils";

interface CrisisPercentFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly helperText?: string;
  readonly error?: string | undefined;
  readonly showValidCheck?: boolean;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
}

function CrisisPercentField({
  id,
  label,
  value,
  placeholder,
  helperText,
  error,
  showValidCheck = false,
  onChange,
  onBlur,
}: CrisisPercentFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-ink-primary">
          {label} <span className="text-negative">*</span>
        </label>
        {showValidCheck && (
          <CheckCircle2
            className="h-3.5 w-3.5 shrink-0 text-positive"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="relative">
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={error !== undefined ? "true" : undefined}
          className={cn(
            "pr-7 text-right tabular-nums",
            error !== undefined && "border-negative",
          )}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-muted"
        >
          %
        </span>
      </div>
      {error !== undefined ? (
        <p role="alert" className="text-[11px] text-negative">
          {error}
        </p>
      ) : (
        helperText !== undefined && (
          <p className="text-[11px] text-ink-muted">{helperText}</p>
        )
      )}
    </div>
  );
}

export interface CustomCrisisFormFieldsProps {
  readonly draft: CustomCrisisDraft;
  readonly validFields: CustomCrisisValidMap;
  readonly getVisibleError: (field: CustomCrisisField) => string | undefined;
  readonly onChange: (field: CustomCrisisField, value: string) => void;
  readonly onBlur: (field: CustomCrisisField) => void;
}

function CrisisIdentitySection({
  draft,
  getVisibleError,
  onChange,
  onBlur,
}: Omit<CustomCrisisFormFieldsProps, "validFields">) {
  const nameError = getVisibleError("name");
  const peakError = getVisibleError("peakMonth");
  const troughError = getVisibleError("troughMonth");
  const recoveryError = getVisibleError("recoveryMonths");

  return (
    <section className="space-y-3">
      <h3 className="font-display text-[13px] font-semibold text-ink-primary">
        1. Identificación y ventana temporal
      </h3>
      <div className="space-y-1.5">
        <label
          htmlFor="crisis-name"
          className="text-xs font-medium text-ink-primary"
        >
          Nombre del episodio <span className="text-negative">*</span>
        </label>
        <Input
          id="crisis-name"
          type="text"
          placeholder="Ej. Crisis de deuda europea (2011)"
          value={draft.name}
          onChange={(event) => onChange("name", event.target.value)}
          onBlur={() => onBlur("name")}
          aria-invalid={nameError !== undefined ? "true" : undefined}
        />
        {nameError !== undefined && (
          <p role="alert" className="text-[11px] text-negative">
            {nameError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="crisis-peak-month"
            className="text-xs font-medium text-ink-primary"
          >
            Mes pico (AAAA-MM) <span className="text-negative">*</span>
          </label>
          <Input
            id="crisis-peak-month"
            type="text"
            placeholder="2011-04"
            value={draft.peakMonth}
            onChange={(event) => onChange("peakMonth", event.target.value)}
            onBlur={() => onBlur("peakMonth")}
            aria-invalid={peakError !== undefined ? "true" : undefined}
            className="tabular-nums"
          />
          {peakError !== undefined && (
            <p role="alert" className="text-[11px] text-negative">
              {peakError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="crisis-trough-month"
            className="text-xs font-medium text-ink-primary"
          >
            Mes valle (AAAA-MM) <span className="text-negative">*</span>
          </label>
          <Input
            id="crisis-trough-month"
            type="text"
            placeholder="2011-09"
            value={draft.troughMonth}
            onChange={(event) => onChange("troughMonth", event.target.value)}
            onBlur={() => onBlur("troughMonth")}
            aria-invalid={troughError !== undefined ? "true" : undefined}
            className="tabular-nums"
          />
          {troughError !== undefined && (
            <p role="alert" className="text-[11px] text-negative">
              {troughError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="crisis-recovery-months"
            className="text-xs font-medium text-ink-primary"
          >
            Meses recuperación <span className="text-negative">*</span>
          </label>
          <Input
            id="crisis-recovery-months"
            type="text"
            inputMode="numeric"
            placeholder="14"
            value={draft.recoveryMonths}
            onChange={(event) => onChange("recoveryMonths", event.target.value)}
            onBlur={() => onBlur("recoveryMonths")}
            aria-invalid={recoveryError !== undefined ? "true" : undefined}
            className="text-right tabular-nums"
          />
          {recoveryError !== undefined && (
            <p role="alert" className="text-[11px] text-negative">
              {recoveryError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function CrisisReturnsSections({
  draft,
  validFields,
  getVisibleError,
  onChange,
  onBlur,
}: CustomCrisisFormFieldsProps) {
  return (
    <>
      <section className="space-y-3 border-t border-border pt-5">
        <h3 className="font-display text-[13px] font-semibold text-ink-primary">
          2. Índices de referencia en EUR
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CrisisPercentField
            id="crisis-msci-drawdown"
            label="Caída MSCI World EUR (RV global)"
            value={draft.msciWorldDrawdown}
            placeholder="-19,2"
            helperText="Debe ser negativa; aplica también al proxy RV global"
            error={getVisibleError("msciWorldDrawdown")}
            showValidCheck={validFields.msciWorldDrawdown}
            onChange={(value) => onChange("msciWorldDrawdown", value)}
            onBlur={() => onBlur("msciWorldDrawdown")}
          />
          <CrisisPercentField
            id="crisis-balanced-drawdown"
            label="Caída Cartera 60/40 global EUR"
            value={draft.balanced6040Drawdown}
            placeholder="-11,4"
            helperText="Aplica también al proxy Mixto 60/40"
            error={getVisibleError("balanced6040Drawdown")}
            showValidCheck={validFields.balanced6040Drawdown}
            onChange={(value) => onChange("balanced6040Drawdown", value)}
            onBlur={() => onBlur("balanced6040Drawdown")}
          />
        </div>
      </section>

      <section className="space-y-3 border-t border-border pt-5">
        <h3 className="font-display text-[13px] font-semibold text-ink-primary">
          3. Comportamiento de los proxies de categoría en EUR
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CrisisPercentField
            id="crisis-bond-drawdown"
            label="Renta fija agregada EUR"
            value={draft.bondEurDrawdown}
            placeholder="+1,8"
            error={getVisibleError("bondEurDrawdown")}
            showValidCheck={validFields.bondEurDrawdown}
            onChange={(value) => onChange("bondEurDrawdown", value)}
            onBlur={() => onBlur("bondEurDrawdown")}
          />
          <CrisisPercentField
            id="crisis-cash-drawdown"
            label="Monetario y liquidez EUR"
            value={draft.cashEurDrawdown}
            placeholder="+0,5"
            error={getVisibleError("cashEurDrawdown")}
            showValidCheck={validFields.cashEurDrawdown}
            onChange={(value) => onChange("cashEurDrawdown", value)}
            onBlur={() => onBlur("cashEurDrawdown")}
          />
          <CrisisPercentField
            id="crisis-gold-drawdown"
            label="Oro / materias primas EUR"
            value={draft.goldEurDrawdown}
            placeholder="Ej. +18,5"
            error={getVisibleError("goldEurDrawdown")}
            showValidCheck={validFields.goldEurDrawdown}
            onChange={(value) => onChange("goldEurDrawdown", value)}
            onBlur={() => onBlur("goldEurDrawdown")}
          />
          <CrisisPercentField
            id="crisis-alternatives-drawdown"
            label="Alternativos e ilíquidos"
            value={draft.alternativesDrawdown}
            placeholder="Ej. -6,5"
            error={getVisibleError("alternativesDrawdown")}
            showValidCheck={validFields.alternativesDrawdown}
            onChange={(value) => onChange("alternativesDrawdown", value)}
            onBlur={() => onBlur("alternativesDrawdown")}
          />
        </div>
      </section>
    </>
  );
}

export function CustomCrisisFormFields(props: CustomCrisisFormFieldsProps) {
  const descriptionError = props.getVisibleError("description");

  return (
    <div className="space-y-6 p-6">
      <CrisisIdentitySection
        draft={props.draft}
        getVisibleError={props.getVisibleError}
        onChange={props.onChange}
        onBlur={props.onBlur}
      />

      <CrisisReturnsSections {...props} />

      <section className="space-y-3 border-t border-border pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-[13px] font-semibold text-ink-primary">
            4. Contexto histórico (opcional)
          </h3>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {props.draft.description.length}/{STRESS_NOTES_MAX_LENGTH}
          </span>
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="crisis-description"
            className="text-xs font-medium text-ink-secondary"
          >
            Nota descriptiva (opcional)
          </label>
          <Textarea
            id="crisis-description"
            rows={2}
            placeholder="Ej. Caída en mercados europeos por tensiones de deuda soberana en la eurozona."
            value={props.draft.description}
            onChange={(event) =>
              props.onChange("description", event.target.value)
            }
            onBlur={() => props.onBlur("description")}
            aria-invalid={descriptionError !== undefined ? "true" : undefined}
          />
          {descriptionError !== undefined && (
            <p role="alert" className="text-[11px] text-negative">
              {descriptionError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
