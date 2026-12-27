import {
  type ExecutiveReportBlockKey,
  ExecutiveReportBlockKeySchema,
  ExecutiveReportQuerySchema,
  MAX_EXECUTIVE_REPORT_MONTHS,
  type ReportPeriodPreset,
  type ReportsMetadataResponseDto,
} from "@/shared/contracts/reports.contract";
import { formatYearMonthLong } from "@/shared/formatters/date";

export type ReportQuarter = 1 | 2 | 3 | 4;

export interface ReportPresetOption {
  readonly key: ReportPeriodPreset;
  readonly label: string;
}

export interface ExecutiveBlockOption {
  readonly key: ExecutiveReportBlockKey;
  readonly title: string;
  readonly description: string;
}

export interface ResolvedReportPeriod {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly monthsCount: number;
  readonly usedCurrentMonthFallback: boolean;
}

export type CustomPeriodValidationResult =
  | {
      readonly ok: true;
      readonly fromMonth: string;
      readonly toMonth: string;
      readonly monthsCount: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
      readonly field: "fromMonth" | "toMonth";
    };

export interface ExecutivePrintQueryParams {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly blocks: readonly ExecutiveReportBlockKey[];
}

export const ALL_EXECUTIVE_REPORT_BLOCKS: readonly ExecutiveReportBlockKey[] = [
  "buckets",
  "accounts_savings",
  "vehicles",
  "goals",
];

export const REPORT_PRESET_OPTIONS: readonly ReportPresetOption[] = [
  { key: "last_closed_month", label: "Último mes cerrado" },
  { key: "quarter", label: "Trimestre" },
  { key: "year", label: "Año" },
  { key: "custom", label: "Personalizado" },
];

export const QUARTER_OPTIONS: readonly {
  readonly value: ReportQuarter;
  readonly label: string;
}[] = [
  { value: 1, label: "T1 (Ene–Mar)" },
  { value: 2, label: "T2 (Abr–Jun)" },
  { value: 3, label: "T3 (Jul–Sep)" },
  { value: 4, label: "T4 (Oct–Dic)" },
];

export const LEDGER_SHEET_LABELS: readonly string[] = [
  "1. Resumen",
  "2. Cuentas",
  "3. Flujo mensual",
  "4. Vehículos",
  "5. Valoraciones",
  "6. Transacciones",
  "7. Objetivos",
  "8. Cubos y rebalanceo",
];

export function getExecutiveBlockOptions(
  targetYear: number,
): readonly ExecutiveBlockOption[] {
  return [
    {
      key: "buckets",
      title: "Cubos patrimoniales y riesgo KID",
      description: "Real vs. objetivo, rebalanceo y KID medio",
    },
    {
      key: "accounts_savings",
      title: "Cuentas y evolución del ahorro",
      description: "Ingresos, gastos, ahorro y saldos por cuenta",
    },
    {
      key: "vehicles",
      title: "Resumen de vehículos en cartera",
      description: "Posiciones activas, aportado y plusvalía",
    },
    {
      key: "goals",
      title: "Estado de objetivos anuales",
      description: `Progreso y ritmo de metas de ${targetYear}`,
    },
  ];
}

function parseYearMonthParts(yearMonth: string): { year: number; month: number } {
  return {
    year: Number.parseInt(yearMonth.slice(0, 4), 10),
    month: Number.parseInt(yearMonth.slice(5, 7), 10),
  };
}

function formatYearMonthParts(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function countMonthsInclusive(
  fromMonth: string,
  toMonth: string,
): number {
  const from = parseYearMonthParts(fromMonth);
  const to = parseYearMonthParts(toMonth);
  return (to.year - from.year) * 12 + (to.month - from.month) + 1;
}

export function getAvailableQuartersForYear(
  year: number,
  currentMonth: string,
): readonly ReportQuarter[] {
  const current = parseYearMonthParts(currentMonth);
  if (year < current.year) {
    return [1, 2, 3, 4];
  }
  if (year > current.year) {
    return [1];
  }
  const maxQuarter = Math.ceil(current.month / 3);
  const quarters: ReportQuarter[] = [];
  for (const q of [1, 2, 3, 4] as const) {
    if (q <= maxQuarter) {
      quarters.push(q);
    }
  }
  return quarters;
}

export function getDefaultQuarterForYear(
  year: number,
  currentMonth: string,
): ReportQuarter {
  const available = getAvailableQuartersForYear(year, currentMonth);
  return available[available.length - 1] ?? 1;
}

export interface ResolvePresetPeriodInput {
  readonly preset: Exclude<ReportPeriodPreset, "custom">;
  readonly metadata: ReportsMetadataResponseDto;
  readonly selectedYear: number;
  readonly selectedQuarter: ReportQuarter;
}

export function resolvePresetPeriod(
  input: ResolvePresetPeriodInput,
): ResolvedReportPeriod {
  const { preset, metadata, selectedYear, selectedQuarter } = input;
  const { currentMonth, latestClosedMonth } = metadata;

  if (preset === "last_closed_month") {
    const resolvedMonth = latestClosedMonth ?? currentMonth;
    return {
      fromMonth: resolvedMonth,
      toMonth: resolvedMonth,
      monthsCount: 1,
      usedCurrentMonthFallback: latestClosedMonth === null,
    };
  }

  if (preset === "quarter") {
    const startMonthNum = (selectedQuarter - 1) * 3 + 1;
    const endMonthNum = startMonthNum + 2;
    const rawFrom = formatYearMonthParts(selectedYear, startMonthNum);
    const rawTo = formatYearMonthParts(selectedYear, endMonthNum);
    const fromMonth = rawFrom > currentMonth ? currentMonth : rawFrom;
    const toMonth = rawTo > currentMonth ? currentMonth : rawTo;
    return {
      fromMonth,
      toMonth,
      monthsCount: countMonthsInclusive(fromMonth, toMonth),
      usedCurrentMonthFallback: false,
    };
  }

  const fromMonth = formatYearMonthParts(selectedYear, 1);
  const rawTo = formatYearMonthParts(selectedYear, 12);
  const toMonth = rawTo > currentMonth ? currentMonth : rawTo;
  const clampedFrom = fromMonth > toMonth ? toMonth : fromMonth;
  return {
    fromMonth: clampedFrom,
    toMonth,
    monthsCount: countMonthsInclusive(clampedFrom, toMonth),
    usedCurrentMonthFallback: false,
  };
}

export function validateCustomPeriod(
  fromMonth: string,
  toMonth: string,
  currentMonth: string,
): CustomPeriodValidationResult {
  const parsed = ExecutiveReportQuerySchema.safeParse({ fromMonth, toMonth });
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path[0] === "toMonth" ? "toMonth" : "fromMonth";
    return {
      ok: false,
      field,
      error: firstIssue?.message ?? "Introduce un rango válido (AAAA-MM).",
    };
  }

  if (parsed.data.toMonth > currentMonth) {
    return {
      ok: false,
      field: "toMonth",
      error: `El mes final no puede ser posterior al mes actual (${currentMonth}).`,
    };
  }

  return {
    ok: true,
    fromMonth: parsed.data.fromMonth,
    toMonth: parsed.data.toMonth,
    monthsCount: countMonthsInclusive(parsed.data.fromMonth, parsed.data.toMonth),
  };
}

export function buildAvailableMonthsList(
  earliestMonth: string | null,
  currentMonth: string,
): readonly string[] {
  const floorMonth =
    earliestMonth !== null && earliestMonth <= currentMonth
      ? earliestMonth
      : currentMonth;
  const { year: startYear, month: startMonth } = parseYearMonthParts(currentMonth);

  const months: string[] = [];
  let year = startYear;
  let month = startMonth;

  while (months.length < MAX_EXECUTIVE_REPORT_MONTHS) {
    const ym = formatYearMonthParts(year, month);
    months.push(ym);
    if (ym <= floorMonth) {
      break;
    }
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }

  return months;
}

export function formatPeriodCoverageLabel(
  fromMonth: string,
  toMonth: string,
  monthsCount: number,
): string {
  if (monthsCount === 1) {
    return `${formatYearMonthLong(fromMonth)} (1 mes)`;
  }
  return `${formatYearMonthLong(fromMonth)} – ${formatYearMonthLong(toMonth)} (${monthsCount} meses)`;
}

function normalizeBlockOrder(
  blocks: readonly ExecutiveReportBlockKey[],
): readonly ExecutiveReportBlockKey[] {
  const set = new Set(blocks);
  return ALL_EXECUTIVE_REPORT_BLOCKS.filter((block) => set.has(block));
}

export function buildExecutivePrintUrl(
  params: ExecutivePrintQueryParams,
): string {
  const orderedBlocks = normalizeBlockOrder(params.blocks);
  const search = new URLSearchParams({
    fromMonth: params.fromMonth,
    toMonth: params.toMonth,
    blocks: orderedBlocks.join(","),
  });
  return `/reports/executive/print?${search.toString()}`;
}

export function parseExecutivePrintSearchParams(
  search: string | URLSearchParams,
): ExecutivePrintQueryParams | null {
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;

  const parsedRange = ExecutiveReportQuerySchema.safeParse({
    fromMonth: params.get("fromMonth") ?? "",
    toMonth: params.get("toMonth") ?? "",
  });

  if (!parsedRange.success) {
    return null;
  }

  const rawBlocks = params.get("blocks");
  if (rawBlocks === null) {
    return {
      fromMonth: parsedRange.data.fromMonth,
      toMonth: parsedRange.data.toMonth,
      blocks: ALL_EXECUTIVE_REPORT_BLOCKS,
    };
  }

  if (rawBlocks.trim().length === 0) {
    return {
      fromMonth: parsedRange.data.fromMonth,
      toMonth: parsedRange.data.toMonth,
      blocks: [],
    };
  }

  const validBlocks: ExecutiveReportBlockKey[] = [];
  for (const token of rawBlocks.split(",")) {
    const parsedBlock = ExecutiveReportBlockKeySchema.safeParse(token.trim());
    if (parsedBlock.success) {
      validBlocks.push(parsedBlock.data);
    }
  }

  return {
    fromMonth: parsedRange.data.fromMonth,
    toMonth: parsedRange.data.toMonth,
    blocks: normalizeBlockOrder(validBlocks),
  };
}
