import { useState } from "react";
import type {
  ExecutiveReportBlockKey,
  ReportPeriodPreset,
  ReportsMetadataResponseDto,
} from "@/shared/contracts/reports.contract";
import {
  ALL_EXECUTIVE_REPORT_BLOCKS,
  type ReportQuarter,
  getAvailableQuartersForYear,
  getDefaultQuarterForYear,
  getExecutiveBlockOptions,
  resolvePresetPeriod,
  validateCustomPeriod,
} from "@/ui/features/reports/reports-period.helpers";

interface DerivedPeriodState {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly monthsCount: number;
  readonly usedCurrentMonthFallback: boolean;
  readonly canOpenPreview: boolean;
  readonly targetYear: number;
}

function deriveExecutivePeriodState(input: {
  readonly preset: ReportPeriodPreset;
  readonly metadata: ReportsMetadataResponseDto;
  readonly selectedYear: number;
  readonly effectiveQuarter: ReportQuarter;
  readonly customFromMonth: string;
  readonly customToMonth: string;
  readonly customValidation: ReturnType<typeof validateCustomPeriod>;
  readonly defaultYear: number;
}): DerivedPeriodState {
  if (input.preset === "custom") {
    const fromMonth = input.customValidation.ok
      ? input.customValidation.fromMonth
      : input.customFromMonth;
    const toMonth = input.customValidation.ok
      ? input.customValidation.toMonth
      : input.customToMonth;
    const targetYear = /^\d{4}-\d{2}$/.test(toMonth)
      ? Number.parseInt(toMonth.slice(0, 4), 10)
      : input.defaultYear;
    return {
      fromMonth,
      toMonth,
      monthsCount: input.customValidation.ok
        ? input.customValidation.monthsCount
        : 0,
      usedCurrentMonthFallback: false,
      canOpenPreview: input.customValidation.ok,
      targetYear,
    };
  }

  const resolved = resolvePresetPeriod({
    preset: input.preset,
    metadata: input.metadata,
    selectedYear: input.selectedYear,
    selectedQuarter: input.effectiveQuarter,
  });
  return {
    fromMonth: resolved.fromMonth,
    toMonth: resolved.toMonth,
    monthsCount: resolved.monthsCount,
    usedCurrentMonthFallback: resolved.usedCurrentMonthFallback,
    canOpenPreview: true,
    targetYear: Number.parseInt(resolved.toMonth.slice(0, 4), 10),
  };
}

export function useExecutiveReportConfig(metadata: ReportsMetadataResponseDto) {
  const defaultYear =
    metadata.availableYears[0] ??
    Number.parseInt(metadata.currentMonth.slice(0, 4), 10);

  const [preset, setPreset] = useState<ReportPeriodPreset>("year");
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [selectedQuarter, setSelectedQuarter] = useState<ReportQuarter>(() =>
    getDefaultQuarterForYear(defaultYear, metadata.currentMonth),
  );
  const [customFromMonth, setCustomFromMonth] = useState<string>(
    `${defaultYear}-01`,
  );
  const [customToMonth, setCustomToMonth] = useState<string>(
    metadata.currentMonth,
  );
  const [selectedBlocks, setSelectedBlocks] = useState<
    readonly ExecutiveReportBlockKey[]
  >(ALL_EXECUTIVE_REPORT_BLOCKS);

  const availableQuarters = getAvailableQuartersForYear(
    selectedYear,
    metadata.currentMonth,
  );
  const effectiveQuarter = availableQuarters.includes(selectedQuarter)
    ? selectedQuarter
    : (availableQuarters[availableQuarters.length - 1] ?? 1);

  const customValidation = validateCustomPeriod(
    customFromMonth.trim(),
    customToMonth.trim(),
    metadata.currentMonth,
  );

  const derived = deriveExecutivePeriodState({
    preset,
    metadata,
    selectedYear,
    effectiveQuarter,
    customFromMonth,
    customToMonth,
    customValidation,
    defaultYear,
  });

  function handleChangeYear(nextYear: number) {
    setSelectedYear(nextYear);
    const nextQuarters = getAvailableQuartersForYear(
      nextYear,
      metadata.currentMonth,
    );
    if (!nextQuarters.includes(selectedQuarter)) {
      setSelectedQuarter(nextQuarters[nextQuarters.length - 1] ?? 1);
    }
  }

  function handleToggleBlock(key: ExecutiveReportBlockKey) {
    setSelectedBlocks((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  return {
    preset,
    setPreset,
    selectedYear,
    availableQuarters,
    effectiveQuarter,
    setSelectedQuarter,
    customFromMonth,
    setCustomFromMonth,
    customToMonth,
    setCustomToMonth,
    selectedBlocks,
    customValidation,
    resolvedFromMonth: derived.fromMonth,
    resolvedToMonth: derived.toMonth,
    resolvedMonthsCount: derived.monthsCount,
    usedCurrentMonthFallback: derived.usedCurrentMonthFallback,
    canOpenPreview: derived.canOpenPreview,
    blockOptions: getExecutiveBlockOptions(derived.targetYear),
    handleChangeYear,
    handleToggleBlock,
  };
}
