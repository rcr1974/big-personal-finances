import { Info } from "lucide-react";
import type { ReportPeriodPreset } from "@/shared/contracts/reports.contract";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  type CustomPeriodValidationResult,
  QUARTER_OPTIONS,
  type ReportQuarter,
  formatPeriodCoverageLabel,
} from "@/ui/features/reports/reports-period.helpers";

export interface ExecutivePeriodControlsProps {
  readonly preset: ReportPeriodPreset;
  readonly availableYears: readonly number[];
  readonly availableQuarters: readonly ReportQuarter[];
  readonly selectedYear: number;
  readonly selectedQuarter: ReportQuarter;
  readonly customFromMonth: string;
  readonly customToMonth: string;
  readonly resolvedFromMonth: string;
  readonly resolvedToMonth: string;
  readonly resolvedMonthsCount: number;
  readonly usedCurrentMonthFallback: boolean;
  readonly customValidation: CustomPeriodValidationResult;
  readonly onChangeYear: (year: number) => void;
  readonly onChangeQuarter: (quarter: ReportQuarter) => void;
  readonly onChangeCustomFrom: (value: string) => void;
  readonly onChangeCustomTo: (value: string) => void;
}

interface YearSelectControlProps {
  readonly id: string;
  readonly ariaLabel: string;
  readonly value: number;
  readonly availableYears: readonly number[];
  readonly onChange: (year: number) => void;
}

function YearSelectControl({
  id,
  ariaLabel,
  value,
  availableYears,
  onChange,
}: YearSelectControlProps) {
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor={id}
        className="text-[13px] font-medium text-ink-secondary"
      >
        Año:
      </label>
      <Select
        value={String(value)}
        onValueChange={(next) => onChange(Number.parseInt(next, 10))}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          className="h-8 w-24 font-medium tabular-nums"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {availableYears.map((year) => (
            <SelectItem
              key={year}
              value={String(year)}
              className="tabular-nums"
            >
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

interface CustomRangeControlsProps {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly validation: CustomPeriodValidationResult;
  readonly coverageText: string;
  readonly onChangeFrom: (value: string) => void;
  readonly onChangeTo: (value: string) => void;
}

function CustomRangeControls({
  fromMonth,
  toMonth,
  validation,
  coverageText,
  onChangeFrom,
  onChangeTo,
}: CustomRangeControlsProps) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label
            htmlFor="executive-report-from-month"
            className="block text-xs font-medium text-ink-secondary"
          >
            Desde
          </label>
          <Input
            id="executive-report-from-month"
            type="text"
            inputMode="numeric"
            placeholder="2026-01"
            maxLength={7}
            value={fromMonth}
            onChange={(event) => onChangeFrom(event.target.value)}
            aria-invalid={
              !validation.ok && validation.field === "fromMonth"
                ? "true"
                : undefined
            }
            className="h-8 w-28 tabular-nums"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="executive-report-to-month"
            className="block text-xs font-medium text-ink-secondary"
          >
            Hasta
          </label>
          <Input
            id="executive-report-to-month"
            type="text"
            inputMode="numeric"
            placeholder="2026-12"
            maxLength={7}
            value={toMonth}
            onChange={(event) => onChangeTo(event.target.value)}
            aria-invalid={
              !validation.ok && validation.field === "toMonth"
                ? "true"
                : undefined
            }
            className="h-8 w-28 tabular-nums"
          />
        </div>
        {validation.ok && (
          <p className="pb-1 text-[13px] text-ink-secondary tabular-nums">
            Cobertura: {coverageText}
          </p>
        )}
      </div>
      {!validation.ok && (
        <p role="alert" className="text-xs text-negative">
          {validation.error}
        </p>
      )}
    </div>
  );
}

export function ExecutivePeriodControls(props: ExecutivePeriodControlsProps) {
  const coverageText = formatPeriodCoverageLabel(
    props.resolvedFromMonth,
    props.resolvedToMonth,
    props.resolvedMonthsCount,
  );

  if (props.preset === "last_closed_month") {
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-ink-secondary tabular-nums">
          Cobertura:{" "}
          <span className="font-medium text-ink-primary">{coverageText}</span>
        </p>
        {props.usedCurrentMonthFallback && (
          <p className="flex items-start gap-1.5 text-xs text-warning-text">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Aún no hay meses cerrados; se utilizará el mes en curso como
              referencia.
            </span>
          </p>
        )}
      </div>
    );
  }

  if (props.preset === "year") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <YearSelectControl
          id="executive-report-year"
          ariaLabel="Año del informe"
          value={props.selectedYear}
          availableYears={props.availableYears}
          onChange={props.onChangeYear}
        />
        <p className="text-[13px] text-ink-secondary tabular-nums">
          Cobertura: {coverageText}
        </p>
      </div>
    );
  }

  if (props.preset === "quarter") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <YearSelectControl
          id="executive-report-quarter-year"
          ariaLabel="Año del trimestre"
          value={props.selectedYear}
          availableYears={props.availableYears}
          onChange={props.onChangeYear}
        />
        <div className="flex items-center gap-2">
          <label
            htmlFor="executive-report-quarter"
            className="text-[13px] font-medium text-ink-secondary"
          >
            Trimestre:
          </label>
          <Select
            value={String(props.selectedQuarter)}
            onValueChange={(value) =>
              props.onChangeQuarter(
                Number.parseInt(value, 10) as ReportQuarter,
              )
            }
          >
            <SelectTrigger
              id="executive-report-quarter"
              aria-label="Trimestre del informe"
              className="h-8 w-36 font-medium"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {QUARTER_OPTIONS.filter((opt) =>
                props.availableQuarters.includes(opt.value),
              ).map((opt) => (
                <SelectItem key={opt.value} value={String(opt.value)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-[13px] text-ink-secondary tabular-nums">
          Cobertura: {coverageText}
        </p>
      </div>
    );
  }

  return (
    <CustomRangeControls
      fromMonth={props.customFromMonth}
      toMonth={props.customToMonth}
      validation={props.customValidation}
      coverageText={coverageText}
      onChangeFrom={props.onChangeCustomFrom}
      onChangeTo={props.onChangeCustomTo}
    />
  );
}
