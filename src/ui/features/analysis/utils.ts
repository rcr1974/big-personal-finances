import type {
  CsvConflictPolicy,
  CsvDetectedFormat,
} from "@/shared/contracts/enums.contract";
import type {
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import { MONTHS_SHORT } from "@/shared/formatters";
import { getReturnSourceLabel } from "@/ui/components/domain/historical/historical-utils";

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
  generic_monthly: "Mensual genérico (Fecha, Último / % var.)",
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
