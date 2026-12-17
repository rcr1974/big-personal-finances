import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }

  nowIso(): string {
    return this.now().toISOString();
  }

  todayIso(): string {
    const current = this.now();
    const year = String(current.getFullYear()).padStart(4, "0");
    const month = String(current.getMonth() + 1).padStart(2, "0");
    const day = String(current.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  currentYearMonth(): YearMonth {
    const current = this.now();
    return YearMonth.of(current.getFullYear(), current.getMonth() + 1);
  }
}
