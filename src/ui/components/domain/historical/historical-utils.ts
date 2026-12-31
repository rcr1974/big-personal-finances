import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  CsvConflictPolicy,
  CsvDetectedFormat,
  InstrumentType,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import type {
  InstrumentAnnualCellDto,
  InstrumentComparisonSummaryDto,
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import {
  getVehicleTypeShortLabel,
  groupDigitsWithDots,
  MONTHS_SHORT,
} from "@/shared/formatters";

export type HistoricalRangePreset = "5y" | "10y" | "all" | "custom";
export type AnalysisRangePreset = HistoricalRangePreset;

export interface HistoricalInstrumentLike {
  readonly id: string;
  readonly name: string;
  readonly type: InstrumentType;
  readonly isBenchmark: boolean;
  readonly isinOrTicker?: string | null | undefined;
  readonly isin?: string | null | undefined;
  readonly ticker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly morningstarId?: string | null | undefined;
  readonly linkedVehicleName?: string | null | undefined;
  readonly inPortfolio?: boolean | undefined;
  readonly matchedVehicleName?: string | null | undefined;
  readonly terBps?: number | null | undefined;
  readonly tags?: readonly string[] | undefined;
}

export interface HistoricalComparisonRowLike<
  TInstrument extends HistoricalInstrumentLike = HistoricalInstrumentLike,
> {
  readonly instrument: TInstrument;
  readonly cellsByYear: Readonly<Record<string, InstrumentAnnualCellDto>>;
  readonly base100ByYear: Readonly<Record<string, number | null>>;
  readonly summary: InstrumentComparisonSummaryDto;
}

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
  { value: "fund_portfolio", label: "Cartera de fondos" },
  { value: "etf", label: "ETF" },
  { value: "stock", label: "Acción" },
  { value: "pension_plan", label: "Plan de pensiones" },
  { value: "index", label: "Índice de referencia" },
];

export const INSTRUMENT_TYPE_BADGE_LABELS: Readonly<
  Record<string, string | undefined>
> = {
  fund: "Fondo",
  fund_portfolio: "Cartera",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan Pensiones",
  index: "Índice",
};

export const RETURN_SOURCE_LABELS: Readonly<Record<ReturnSource, string>> = {
  manual: "Manual",
  csv: "CSV",
  system_seed: "Referencia del sistema",
  yahoo_finance: "Yahoo Finance",
};

export function getInstrumentBadgeLabel(
  instrument: Pick<HistoricalInstrumentLike, "type" | "isBenchmark">,
  catalogOptions?: ListCatalogOptionsResponseDto | undefined,
): string {
  if (instrument.isBenchmark) {
    return "Referencia";
  }
  return getVehicleTypeShortLabel(instrument.type, catalogOptions);
}

export function getInstrumentIdentifierText(
  instrument: Pick<
    HistoricalInstrumentLike,
    "isinOrTicker" | "isin" | "ticker" | "yahooTicker" | "morningstarId"
  >,
): string | null {
  if (
    instrument.isinOrTicker !== undefined &&
    instrument.isinOrTicker !== null &&
    instrument.isinOrTicker.trim().length > 0
  ) {
    return instrument.isinOrTicker.trim();
  }

  if (
    instrument.isin !== undefined &&
    instrument.isin !== null &&
    instrument.isin.trim().length > 0
  ) {
    return instrument.isin.trim();
  }

  const fallback = [instrument.ticker, instrument.morningstarId].filter(
    (part): part is string =>
      part !== undefined && part !== null && part.trim().length > 0,
  );

  return fallback.length > 0 ? fallback.join(" · ") : null;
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
  rows: readonly HistoricalComparisonRowLike[],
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
  rows: readonly HistoricalComparisonRowLike[],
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
  rows: readonly HistoricalComparisonRowLike[],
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
  preset: Exclude<HistoricalRangePreset, "custom">,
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

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesInstrumentSearch(
  instrument: Pick<
    HistoricalInstrumentLike,
    "name" | "isinOrTicker" | "isin" | "ticker" | "yahooTicker" | "morningstarId"
  >,
  query: string,
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length === 0) {
    return true;
  }

  const candidates = [
    instrument.name,
    instrument.isinOrTicker,
    instrument.isin,
    instrument.ticker,
    instrument.yahooTicker,
    instrument.morningstarId,
  ];

  for (const candidate of candidates) {
    if (
      candidate !== undefined &&
      candidate !== null &&
      normalizeSearchText(candidate).includes(normalizedQuery)
    ) {
      return true;
    }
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
  const groupedWhole = groupDigitsWithDots(unsignedWhole);
  return `${isNegative ? "-" : ""}${groupedWhole},${fracPart}`;
}

export const MONTH_SHORT_LABELS = MONTHS_SHORT;

export const MONTHS_DESC_ORDER = [
  12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
] as const;

export function formatMonthYearLabel(period: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period.trim());
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return period;
  }
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const label = MONTH_SHORT_LABELS[monthIndex];
  return label !== undefined ? `${label} ${match[1]}` : period;
}

export function formatIsoDateShortEs(isoDate: string | null): string {
  if (isoDate === null) {
    return "—";
  }
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(
    isoDate.trim(),
  );
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return isoDate;
  }
  const day = Number.parseInt(match[3], 10);
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const monthShort = MONTH_SHORT_LABELS[monthIndex];
  if (monthShort === undefined) {
    return isoDate;
  }
  return `${day} ${monthShort.toLowerCase()} ${match[1]}`;
}

export function formatFileSizeEs(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function getAnnualOriginSubtitle(
  row: Pick<
    InstrumentDetailYearRowDto,
    "annualOrigin" | "explicitAnnualSource" | "monthsWithReturnCount"
  >,
): string {
  if (row.annualOrigin === "computed_monthly") {
    return "Compuesto 12m";
  }
  if (row.annualOrigin === "explicit") {
    if (row.monthsWithReturnCount > 0) {
      return "Explícito";
    }
    if (row.explicitAnnualSource === "system_seed") {
      return "Referencia";
    }
    return getReturnSourceLabel(row.explicitAnnualSource);
  }
  if (row.monthsWithReturnCount > 0) {
    return `${row.monthsWithReturnCount}/12 m`;
  }
  return "Sin datos";
}

export function getMonthlyReturnOriginLabel(
  cell: Pick<MonthlyCellDto, "returnOrigin" | "source">,
): string {
  if (cell.returnOrigin === "derived_from_price") {
    if (cell.source !== null) {
      return `Derivado de precio (${getReturnSourceLabel(cell.source)})`;
    }
    return "Derivado de precio";
  }
  if (cell.returnOrigin === "stored") {
    return getReturnSourceLabel(cell.source);
  }
  if (cell.source !== null) {
    return `${getReturnSourceLabel(cell.source)} · Sin variación`;
  }
  return "Sin dato";
}

export const CSV_DETECTED_FORMAT_LABELS: Readonly<
  Record<CsvDetectedFormat, string>
> = {
  investing_monthly: "Investing.com (Fecha, Último, % var.)",
  generic_monthly: "Mensual genérico / Yahoo (Fecha, Adj Close / % var.)",
  annual: "Anual (Año, % var.)",
};

export const CSV_CONFLICT_POLICY_OPTIONS: readonly {
  readonly value: CsvConflictPolicy;
  readonly label: string;
}[] = [
  {
    value: "overwrite_conflicts",
    label: "Sobrescribir datos existentes",
  },
  {
    value: "skip_conflicts",
    label: "Omitir existentes",
  },
  {
    value: "replace_all",
    label: "Reemplazar serie completa",
  },
];

export function buildMonthlyCsvTemplate(): string {
  return [
    'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
    'Dic 2026,"217,572","224,260","225,100","216,000","-2,98%"',
    'Nov 2026,"224,260","224,967","226,500","223,100","-0,31%"',
    'Oct 2026,"224,967","226,188","227,000","222,400","-0,54%"',
  ].join("\n");
}

export function buildAnnualCsvTemplate(): string {
  return [
    "Año,% var.",
    '2025,"+10,15%"',
    '2024,"+33,20%"',
    '2023,"+22,10%"',
  ].join("\n");
}

export function triggerCsvDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
