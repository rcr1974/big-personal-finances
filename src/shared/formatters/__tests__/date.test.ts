import { describe, expect, it } from "vitest";
import {
  formatYearMonthLong,
  formatYearMonthShort,
} from "@/shared/formatters/date";

describe("formatYearMonthLong", () => {
  it("formatea YYYY-MM a mes completo capitalizado y año", () => {
    expect(formatYearMonthLong("2026-11")).toBe("Noviembre 2026");
    expect(formatYearMonthLong("2026-01")).toBe("Enero 2026");
    expect(formatYearMonthLong("2025-12")).toBe("Diciembre 2025");
  });
});

describe("formatYearMonthShort", () => {
  it("formatea YYYY-MM a mes abreviado y año de dos dígitos", () => {
    expect(formatYearMonthShort("2026-11")).toBe("Nov 26");
    expect(formatYearMonthShort("2026-01")).toBe("Ene 26");
    expect(formatYearMonthShort("2025-12")).toBe("Dic 25");
  });
});
