import { ValidationError } from "@/domain/errors/DomainError";

const YEAR_MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ISO_DATE_REGEX = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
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

export class YearMonth {
  readonly year: number;
  readonly month: number;
  private readonly formatted: string;

  private constructor(year: number, month: number) {
    this.year = year;
    this.month = month;
    this.formatted = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    Object.freeze(this);
  }

  static of(year: number, month: number): YearMonth {
    if (
      !Number.isSafeInteger(year) ||
      !Number.isSafeInteger(month) ||
      year < 1 ||
      year > 9999 ||
      month < 1 ||
      month > 12
    ) {
      throw new ValidationError(
        "El periodo año-mes no es válido (esperado año 0001-9999 y mes 01-12).",
        { year, month },
      );
    }
    return new YearMonth(year, month);
  }

  static parse(raw: string): YearMonth {
    const match = YEAR_MONTH_REGEX.exec(raw);
    if (match === null || match[1] === undefined || match[2] === undefined) {
      throw new ValidationError(
        "Formato de periodo inválido (esperado YYYY-MM).",
        { raw },
      );
    }
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    return YearMonth.of(year, month);
  }

  static fromIsoDate(isoDate: string): YearMonth {
    const match = ISO_DATE_REGEX.exec(isoDate);
    if (
      match === null ||
      match[1] === undefined ||
      match[2] === undefined ||
      match[3] === undefined
    ) {
      throw new ValidationError(
        "Formato de fecha ISO inválido (esperado YYYY-MM-DD).",
        { isoDate },
      );
    }
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);
    if (year < 1 || day > daysInMonth(year, month)) {
      throw new ValidationError("La fecha ISO no corresponde a un día válido.", {
        isoDate,
      });
    }
    return YearMonth.of(year, month);
  }

  next(): YearMonth {
    if (this.month === 12) {
      return YearMonth.of(this.year + 1, 1);
    }
    return YearMonth.of(this.year, this.month + 1);
  }

  previous(): YearMonth {
    if (this.month === 1) {
      return YearMonth.of(this.year - 1, 12);
    }
    return YearMonth.of(this.year, this.month - 1);
  }

  compareTo(other: YearMonth): -1 | 0 | 1 {
    if (this.year !== other.year) {
      return this.year < other.year ? -1 : 1;
    }
    if (this.month !== other.month) {
      return this.month < other.month ? -1 : 1;
    }
    return 0;
  }

  isBefore(other: YearMonth): boolean {
    return this.compareTo(other) === -1;
  }

  isAfter(other: YearMonth): boolean {
    return this.compareTo(other) === 1;
  }

  equals(other: YearMonth): boolean {
    return this.year === other.year && this.month === other.month;
  }

  rangeTo(end: YearMonth): YearMonth[] {
    if (end.isBefore(this)) {
      throw new ValidationError(
        "El periodo final no puede ser anterior al periodo inicial.",
        { start: this.formatted, end: end.formatted },
      );
    }
    const result: YearMonth[] = [];
    let current = YearMonth.of(this.year, this.month);
    while (!current.isAfter(end)) {
      result.push(current);
      if (current.equals(end)) {
        break;
      }
      current = current.next();
    }
    return result;
  }

  toString(): string {
    return this.formatted;
  }
}
