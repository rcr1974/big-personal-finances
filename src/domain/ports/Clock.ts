import type { YearMonth } from "@/domain/value-objects/YearMonth";

export interface Clock {
  now(): Date;
  nowIso(): string;
  todayIso(): string;
  currentYearMonth(): YearMonth;
}
