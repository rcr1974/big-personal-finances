import { Check, FileBarChart2, Printer } from "lucide-react";
import { useState } from "react";
import type {
  ExecutiveReportBlockKey,
  ReportPeriodPreset,
  ReportsMetadataResponseDto,
} from "@/shared/contracts/reports.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { ExecutivePeriodControls } from "@/ui/features/reports/ExecutivePeriodControls";
import {
  ALL_EXECUTIVE_REPORT_BLOCKS,
  type ExecutiveBlockOption,
  REPORT_PRESET_OPTIONS,
  type ReportQuarter,
  buildExecutivePrintUrl,
  getAvailableQuartersForYear,
  getDefaultQuarterForYear,
  getExecutiveBlockOptions,
  resolvePresetPeriod,
  validateCustomPeriod,
} from "@/ui/features/reports/reports-period.helpers";
import { cn } from "@/ui/lib/utils";

export interface ExecutiveReportCardProps {
  readonly metadata: ReportsMetadataResponseDto;
  readonly onOpenPrintPreview: (url: string) => void;
}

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

function useExecutiveReportConfig(metadata: ReportsMetadataResponseDto) {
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

interface ExecutiveBlocksGridProps {
  readonly blockOptions: readonly ExecutiveBlockOption[];
  readonly selectedBlocks: readonly ExecutiveReportBlockKey[];
  readonly onToggleBlock: (key: ExecutiveReportBlockKey) => void;
}

function ExecutiveBlocksGrid({
  blockOptions,
  selectedBlocks,
  onToggleBlock,
}: ExecutiveBlocksGridProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {blockOptions.map((block) => {
        const isChecked = selectedBlocks.includes(block.key);
        return (
          <label
            key={block.key}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-control border p-3 transition-colors duration-150",
              isChecked
                ? "border-border bg-surface-subtle/50"
                : "border-border bg-surface hover:bg-surface-hover/50",
            )}
          >
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggleBlock(block.key)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors",
                isChecked
                  ? "border-brand bg-brand text-white"
                  : "border-border-strong bg-surface",
              )}
            >
              {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
            </span>
            <span className="space-y-0.5">
              <span className="block text-[13px] font-medium text-ink-primary">
                {block.title}
              </span>
              <span className="block text-xs leading-4 text-ink-secondary">
                {block.description}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function ExecutiveReportCard({
  metadata,
  onOpenPrintPreview,
}: ExecutiveReportCardProps) {
  const config = useExecutiveReportConfig(metadata);

  function handleOpenPrint() {
    if (!config.canOpenPreview) {
      return;
    }
    const url = buildExecutivePrintUrl({
      fromMonth: config.resolvedFromMonth,
      toMonth: config.resolvedToMonth,
      blocks: config.selectedBlocks,
    });
    onOpenPrintPreview(url);
  }

  return (
    <section className="flex w-full flex-col justify-between rounded-card border border-border bg-surface shadow-card">
      <div className="space-y-6 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand">
              <FileBarChart2 className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-semibold text-ink-primary">
                Dossier de situación y evolución
              </h2>
              <p className="text-[13px] text-ink-secondary">
                Informe visual listo para imprimir o guardar como PDF desde el
                navegador.
              </p>
            </div>
          </div>
          <Badge variant="brand" className="shrink-0">
            PDF · Hoja A4
          </Badge>
        </div>

        <div className="space-y-3">
          <p className="text-[13px] font-semibold text-ink-primary">
            Periodo del informe
          </p>
          <div
            role="group"
            aria-label="Presets de periodo del informe"
            className="inline-flex flex-wrap gap-1 rounded-control bg-surface-subtle p-1"
          >
            {REPORT_PRESET_OPTIONS.map((option) => {
              const isActive = config.preset === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => config.setPreset(option.key)}
                  className={cn(
                    "rounded-sm px-3 py-1.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer",
                    isActive
                      ? "bg-brand-soft font-medium text-brand shadow-xs"
                      : "text-ink-secondary hover:text-ink-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <ExecutivePeriodControls
            preset={config.preset}
            availableYears={metadata.availableYears}
            availableQuarters={config.availableQuarters}
            selectedYear={config.selectedYear}
            selectedQuarter={config.effectiveQuarter}
            customFromMonth={config.customFromMonth}
            customToMonth={config.customToMonth}
            resolvedFromMonth={config.resolvedFromMonth}
            resolvedToMonth={config.resolvedToMonth}
            resolvedMonthsCount={config.resolvedMonthsCount}
            usedCurrentMonthFallback={config.usedCurrentMonthFallback}
            customValidation={config.customValidation}
            onChangeYear={config.handleChangeYear}
            onChangeQuarter={config.setSelectedQuarter}
            onChangeCustomFrom={config.setCustomFromMonth}
            onChangeCustomTo={config.setCustomToMonth}
          />
        </div>

        <div className="space-y-3">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold text-ink-primary">
              Bloques incluidos
            </p>
            <p className="text-xs text-ink-secondary">
              Base siempre incluida: KPIs de patrimonio, evolución patrimonial y
              distribución por tipo y entidad.
            </p>
          </div>
          <ExecutiveBlocksGrid
            blockOptions={config.blockOptions}
            selectedBlocks={config.selectedBlocks}
            onToggleBlock={config.handleToggleBlock}
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-border px-6 py-4">
        <Button
          type="button"
          onClick={handleOpenPrint}
          disabled={!config.canOpenPreview}
        >
          <Printer className="h-4 w-4" />
          Abrir vista previa e imprimir PDF
        </Button>
      </div>
    </section>
  );
}
