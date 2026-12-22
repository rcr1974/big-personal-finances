const MONTHS_LONG = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

function parseYearMonthParts(ym: string): { year: string; monthIndex: number } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym);
  if (match === null) {
    return { year: ym, monthIndex: -1 };
  }

  const year = match[1] ?? ym;
  const monthStr = match[2] ?? "01";
  return { year, monthIndex: Number.parseInt(monthStr, 10) - 1 };
}

export function formatYearMonthLong(ym: string): string {
  const { year, monthIndex } = parseYearMonthParts(ym);
  const monthName = MONTHS_LONG[monthIndex];
  if (monthName === undefined) {
    return ym;
  }
  return `${monthName} ${year}`;
}

export function formatYearMonthShort(ym: string): string {
  const { year, monthIndex } = parseYearMonthParts(ym);
  const monthName = MONTHS_SHORT[monthIndex];
  if (monthName === undefined) {
    return ym;
  }
  return `${monthName} ${year.slice(-2)}`;
}
