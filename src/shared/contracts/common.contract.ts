import { z } from "zod";

export const ApiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiErrorDto = z.infer<typeof ApiErrorSchema>;

export const YearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Formato esperado YYYY-MM");

export type YearMonthString = z.infer<typeof YearMonthSchema>;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInCalendarMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isRealCalendarIsoDate(raw: string): boolean {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(raw);
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return false;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  return year >= 1 && day <= daysInCalendarMonth(year, month);
}

export const IsoDateSchema = z
  .string()
  .regex(
    /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
    "Formato esperado YYYY-MM-DD",
  )
  .refine(isRealCalendarIsoDate, "La fecha no corresponde a un día válido");

export const CentsSchema = z
  .number()
  .int("El importe debe ser un entero en céntimos");

export const YAHOO_TICKER_REGEX = /^[A-Z0-9^][A-Z0-9.\-=^]{0,23}$/;

export const YahooTickerSchema = z
  .string()
  .trim()
  .min(1, "El ticker de Yahoo Finance es obligatorio")
  .max(24, "Máximo 24 caracteres")
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => YAHOO_TICKER_REGEX.test(value),
    "Formato de ticker Yahoo no válido (usa letras, números y . - = ^, ej. VWCE.DE o 0P00000RQC.F)",
  );

export const OptionalYahooTickerInputSchema = z
  .string()
  .trim()
  .max(24, "Máximo 24 caracteres")
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    if (value === null || value === "") {
      return null;
    }
    return value.toUpperCase();
  })
  .refine(
    (value) =>
      value === undefined || value === null || YAHOO_TICKER_REGEX.test(value),
    "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F)",
  );
