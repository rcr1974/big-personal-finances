import type {
  InstrumentType,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import type {
  AnalysisInstrumentDto,
  InstrumentComparisonRowDto,
} from "@/shared/contracts/instruments.contract";

export type AnalysisRangePreset = "5y" | "10y" | "all" | "custom";

export const MAX_BAR_CHART_INSTRUMENTS = 5;

export const SERIES_COLORS: readonly string[] = [
  "var(--color-series-1)",
  "var(--color-series-2)",
  "var(--color-series-3)",
  "var(--color-series-4)",
  "var(--color-series-5)",
  "var(--color-series-6)",
  "var(--color-series-7)",
  "var(--color-series-8)",
];

export const INSTRUMENT_TYPE_OPTIONS: readonly {
  readonly value: InstrumentType;
  readonly label: string;
}[] = [
  { value: "fund", label: "Fondo de inversión" },
  { value: "etf", label: "ETF" },
  { value: "stock", label: "Acción" },
  { value: "pension_plan", label: "Plan de pensiones" },
  { value: "index", label: "Índice de referencia" },
];

export const INSTRUMENT_TYPE_BADGE_LABELS: Readonly<
  Record<InstrumentType, string>
> = {
  fund: "Fondo",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan Pensiones",
  index: "Índice",
};

export const RETURN_SOURCE_LABELS: Readonly<Record<ReturnSource, string>> = {
  manual: "Manual",
  csv: "CSV",
  system_seed: "Referencia del sistema",
};

export function getInstrumentBadgeLabel(
  instrument: Pick<AnalysisInstrumentDto, "type" | "isBenchmark">,
): string {
  if (instrument.isBenchmark) {
    return "Referencia";
  }
  return INSTRUMENT_TYPE_BADGE_LABELS[instrument.type];
}

export function getReturnSourceLabel(source: ReturnSource | null): string {
  if (source === null) {
    return "Sin dato";
  }
  return RETURN_SOURCE_LABELS[source];
}

export function getReturnToneClass(bps: number | null): string {
  if (bps === null) {
    return "text-ink-muted";
  }
  if (bps > 0) {
    return "text-positive-text";
  }
  if (bps < 0) {
    return "text-negative";
  }
  return "text-ink-primary";
}

export function assignInstrumentColors(
  rows: readonly InstrumentComparisonRowDto[],
): Map<string, string> {
  const map = new Map<string, string>();
  const nonBenchmarkPalette = SERIES_COLORS.slice(1);
  let nonBenchmarkIndex = 0;

  for (const row of rows) {
    if (row.instrument.isBenchmark) {
      map.set(row.instrument.id, SERIES_COLORS[0] ?? "var(--color-series-1)");
    } else {
      const color =
        nonBenchmarkPalette[nonBenchmarkIndex % nonBenchmarkPalette.length] ??
        "var(--color-series-2)";
      map.set(row.instrument.id, color);
      nonBenchmarkIndex += 1;
    }
  }

  return map;
}

export function resolveInitialBarSelection(
  rows: readonly InstrumentComparisonRowDto[],
  maxCount = MAX_BAR_CHART_INSTRUMENTS,
): string[] {
  const ordered = [
    ...rows.filter((row) => row.instrument.isBenchmark),
    ...rows.filter((row) => !row.instrument.isBenchmark),
  ];
  return ordered.slice(0, maxCount).map((row) => row.instrument.id);
}

export function reconcileBarSelection(
  previousIds: readonly string[],
  rows: readonly InstrumentComparisonRowDto[],
  hasUserCustomized: boolean,
  maxCount = MAX_BAR_CHART_INSTRUMENTS,
): string[] {
  const validIds = new Set(rows.map((row) => row.instrument.id));
  const preserved = previousIds.filter((id) => validIds.has(id));

  if (hasUserCustomized) {
    return preserved.slice(0, maxCount);
  }

  if (preserved.length === 0) {
    return resolveInitialBarSelection(rows, maxCount);
  }

  const defaults = resolveInitialBarSelection(rows, maxCount);
  const merged = [...preserved];
  for (const id of defaults) {
    if (merged.length >= maxCount) {
      break;
    }
    if (!merged.includes(id)) {
      merged.push(id);
    }
  }
  return merged;
}

export function computePresetYearRange(
  preset: Exclude<AnalysisRangePreset, "custom">,
  availableMinYear: number | null,
  availableMaxYear: number | null,
): { fromYear: number | undefined; toYear: number | undefined } {
  if (preset === "all" || availableMaxYear === null) {
    return { fromYear: undefined, toYear: undefined };
  }

  const span = preset === "5y" ? 4 : 9;
  const rawFrom = Math.max(1900, availableMaxYear - span);
  const clampedFrom =
    availableMinYear !== null ? Math.max(availableMinYear, rawFrom) : rawFrom;

  return {
    fromYear: clampedFrom,
    toYear: availableMaxYear,
  };
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesInstrumentSearch(
  instrument: Pick<AnalysisInstrumentDto, "name" | "isinOrTicker">,
  query: string,
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length === 0) {
    return true;
  }

  if (normalizeSearchText(instrument.name).includes(normalizedQuery)) {
    return true;
  }

  if (
    instrument.isinOrTicker !== null &&
    normalizeSearchText(instrument.isinOrTicker).includes(normalizedQuery)
  ) {
    return true;
  }

  return false;
}

export function parseYearInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return null;
  }
  const year = Number(trimmed);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return null;
  }
  return year;
}

export function formatBase100Value(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "N/D";
  }
  const normalized = Object.is(value, -0) ? 0 : value;
  const fixed = normalized.toFixed(2);
  const [wholePart = "0", fracPart = "00"] = fixed.split(".");
  const isNegative = wholePart.startsWith("-");
  const unsignedWhole = isNegative ? wholePart.slice(1) : wholePart;
  const groupedWhole = unsignedWhole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${isNegative ? "-" : ""}${groupedWhole},${fracPart}`;
}
