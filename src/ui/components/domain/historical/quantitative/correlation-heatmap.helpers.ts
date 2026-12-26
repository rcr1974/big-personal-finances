import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";

export const MAX_CORRELATION_INSTRUMENTS = 12;

export interface CorrelationCellVisual {
  readonly cellClassName: string;
  readonly isDiagonal: boolean;
}

export interface CorrelationTooltipInput {
  readonly rowName: string;
  readonly colName: string;
  readonly correlation: number | null;
  readonly commonMonthsCount: number;
  readonly isLowSample: boolean;
}

export interface CorrelationTooltipCopy {
  readonly title: string;
  readonly detail: string;
  readonly warning: string | null;
}

export function formatCorrelationValue(
  correlation: number | null,
  signed = false,
): string {
  if (correlation === null || !Number.isFinite(correlation)) return "N/D";
  const normalized = Object.is(correlation, -0) ? 0 : correlation;
  const formatted = Math.abs(normalized).toFixed(2).replace(".", ",");
  if (normalized < 0) return `-${formatted}`;
  return signed && normalized > 0 ? `+${formatted}` : formatted;
}

export function getCorrelationCellVisual(
  correlation: number | null,
  isDiagonal: boolean,
): CorrelationCellVisual {
  if (isDiagonal) {
    return {
      cellClassName: "bg-surface-subtle text-ink-secondary font-medium",
      isDiagonal: true,
    };
  }
  if (correlation === null || !Number.isFinite(correlation)) {
    return {
      cellClassName: "bg-surface-subtle/50 text-ink-muted font-medium",
      isDiagonal: false,
    };
  }
  if (correlation >= 0.8) {
    return { cellClassName: "bg-brand text-white font-semibold", isDiagonal: false };
  }
  if (correlation >= 0.5) {
    return { cellClassName: "bg-brand-soft text-brand font-medium", isDiagonal: false };
  }
  if (correlation >= 0.2) {
    return { cellClassName: "bg-brand-soft/45 text-ink-primary font-medium", isDiagonal: false };
  }
  if (correlation > -0.2) {
    return { cellClassName: "bg-surface-subtle/70 text-ink-primary font-medium", isDiagonal: false };
  }
  if (correlation > -0.5) {
    return { cellClassName: "bg-negative-soft text-negative-ink font-medium", isDiagonal: false };
  }
  return { cellClassName: "bg-negative/85 text-white font-semibold", isDiagonal: false };
}

export function resolveDefaultCorrelationInstrumentIds(
  rows: readonly InstrumentQuantitativeRowDto[],
  benchmarkInstrumentId: string | null,
): string[] {
  const eligible = rows.filter((row) => row.risk.hasSufficientMonthlyData);
  const benchmark = eligible.filter(
    (row) => row.instrument.id === benchmarkInstrumentId,
  );
  const others = eligible
    .filter((row) => row.instrument.id !== benchmarkInstrumentId)
    .sort((a, b) => a.instrument.name.localeCompare(b.instrument.name, "es"));
  return [...benchmark, ...others]
    .slice(0, MAX_CORRELATION_INSTRUMENTS)
    .map((row) => row.instrument.id);
}

export function buildCorrelationTooltipCopy(
  input: CorrelationTooltipInput,
): CorrelationTooltipCopy {
  const title = `${input.rowName} vs. ${input.colName}`;
  const unit = input.commonMonthsCount === 1 ? "mes común" : "meses comunes";
  const monthsText = `${input.commonMonthsCount} ${unit}`;
  if (input.correlation === null) {
    return {
      title,
      detail: `Correlación: N/D · Basado en ${monthsText} (mín. 12 meses)`,
      warning: null,
    };
  }
  return {
    title,
    detail: `Correlación: ${formatCorrelationValue(input.correlation, true)} · Basado en ${monthsText}`,
    warning: input.isLowSample
      ? "Muestra reducida (< 24 meses comunes): interpretar con cautela."
      : null,
  };
}

export function buildCorrelationCellAriaLabel(
  input: CorrelationTooltipInput,
): string {
  const sampleNote =
    input.correlation !== null && input.isLowSample
      ? ", muestra reducida menor de 24 meses"
      : "";
  return `${input.rowName} frente a ${input.colName}: correlación ${formatCorrelationValue(input.correlation)} con ${input.commonMonthsCount} meses comunes${sampleNote}`;
}
