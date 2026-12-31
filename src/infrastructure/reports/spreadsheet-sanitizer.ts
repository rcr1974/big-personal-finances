import { ValidationError } from "@/domain/errors/DomainError";
import { trimCharFromEnds } from "@/shared/formatters";

const FORMULA_PREFIX_CHARS = new Set(["=", "+", "-", "@"]);
const DANGEROUS_CONTROL_PREFIX_CHARS = new Set(["\t", "\r"]);
const MAX_SHEET_NAME_LENGTH = 31;
const INVALID_SHEET_NAME_CHARS = /[[\]:*?/\\]+/g;
const SAFE_YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function sanitizeSpreadsheetText(raw: string): string {
  const withoutNul = raw.replaceAll("\0", "");
  if (withoutNul.length === 0) {
    return "";
  }

  const firstChar = withoutNul.charAt(0);
  if (
    FORMULA_PREFIX_CHARS.has(firstChar) ||
    DANGEROUS_CONTROL_PREFIX_CHARS.has(firstChar)
  ) {
    return `'${withoutNul}`;
  }

  const firstNonWhitespace = withoutNul.trimStart().charAt(0);
  if (FORMULA_PREFIX_CHARS.has(firstNonWhitespace)) {
    return `'${withoutNul}`;
  }

  return withoutNul;
}

export function sanitizeSheetName(rawName: string): string {
  const withoutInvalid = rawName
    .replaceAll("\0", "")
    .replace(INVALID_SHEET_NAME_CHARS, " ")
    .trim();
  const cleaned = trimCharFromEnds(withoutInvalid, "'").trim();

  if (cleaned.length === 0) {
    return "Hoja";
  }

  const truncated = trimCharFromEnds(
    cleaned.slice(0, MAX_SHEET_NAME_LENGTH).trim(),
    "'",
  ).trim();

  return truncated.length > 0 ? truncated : "Hoja";
}

export function buildLedgerFilename(asOfMonth: string): string {
  if (!SAFE_YEAR_MONTH_REGEX.test(asOfMonth)) {
    throw new ValidationError(
      "El mes de corte para el nombre del archivo Excel no es válido.",
      { asOfMonth },
    );
  }
  return `fintrack-libro-contable-${asOfMonth}.xlsx`;
}
