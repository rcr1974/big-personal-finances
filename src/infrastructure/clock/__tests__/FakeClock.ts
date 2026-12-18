import type { Clock } from "@/domain/ports/Clock";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export class FakeClock implements Clock {
  private current: Date;

  constructor(initialIso = "2026-03-01T10:00:00.000Z") {
    this.current = new Date(initialIso);
  }

  setIso(iso: string): void {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  nowIso(): string {
    return this.current.toISOString();
  }

  todayIso(): string {
    return this.current.toISOString().slice(0, 10);
  }

  currentYearMonth(): YearMonth {
    return YearMonth.of(
      this.current.getUTCFullYear(),
      this.current.getUTCMonth() + 1,
    );
  }
}
