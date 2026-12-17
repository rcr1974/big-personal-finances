import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";

describe("YearMonth (Value Object)", () => {
  it("parsea y construye periodos YYYY-MM válidos", () => {
    const parsed = YearMonth.parse("2026-11");
    expect(parsed.year).toBe(2026);
    expect(parsed.month).toBe(11);
    expect(parsed.toString()).toBe("2026-11");

    const fromOf = YearMonth.of(2026, 1);
    expect(fromOf.toString()).toBe("2026-01");
  });

  it("rechaza cadenas o componentes inválidos con ValidationError", () => {
    expect(() => YearMonth.parse("2026-00")).toThrow(ValidationError);
    expect(() => YearMonth.parse("2026-13")).toThrow(ValidationError);
    expect(() => YearMonth.parse("2026-1")).toThrow(ValidationError);
    expect(() => YearMonth.parse("26-01")).toThrow(ValidationError);
    expect(() => YearMonth.parse("0000-01")).toThrow(ValidationError);
    expect(() => YearMonth.parse("2026/01")).toThrow(ValidationError);

    expect(() => YearMonth.of(2026, 0)).toThrow(ValidationError);
    expect(() => YearMonth.of(2026, 13)).toThrow(ValidationError);
    expect(() => YearMonth.of(2026.5, 5)).toThrow(ValidationError);
    expect(() => YearMonth.of(0, 5)).toThrow(ValidationError);
  });

  it("construye YearMonth desde una fecha ISO YYYY-MM-DD válida y rechaza fechas imposibles", () => {
    expect(YearMonth.fromIsoDate("2026-11-05").toString()).toBe("2026-11");
    expect(YearMonth.fromIsoDate("2024-02-29").toString()).toBe("2024-02");

    expect(() => YearMonth.fromIsoDate("2026-02-29")).toThrow(ValidationError);
    expect(() => YearMonth.fromIsoDate("2026-02-30")).toThrow(ValidationError);
    expect(() => YearMonth.fromIsoDate("2026-04-31")).toThrow(ValidationError);
    expect(() => YearMonth.fromIsoDate("2026-13-01")).toThrow(ValidationError);
    expect(() => YearMonth.fromIsoDate("2026-11-5")).toThrow(ValidationError);
  });

  it("calcula next() y previous() cruzando cambios de año", () => {
    expect(YearMonth.parse("2026-12").next().toString()).toBe("2027-01");
    expect(YearMonth.parse("2026-01").previous().toString()).toBe("2025-12");
    expect(YearMonth.parse("2026-05").next().toString()).toBe("2026-06");
    expect(YearMonth.parse("2026-05").previous().toString()).toBe("2026-04");
  });

  it("compara orden e igualdad correctamente", () => {
    const jan = YearMonth.parse("2026-01");
    const feb = YearMonth.parse("2026-02");
    const janCopy = YearMonth.of(2026, 1);

    expect(jan.equals(janCopy)).toBe(true);
    expect(jan.equals(feb)).toBe(false);
    expect(jan.compareTo(feb)).toBe(-1);
    expect(jan.compareTo(janCopy)).toBe(0);
    expect(feb.compareTo(jan)).toBe(1);
    expect(jan.isBefore(feb)).toBe(true);
    expect(feb.isBefore(jan)).toBe(false);
    expect(feb.isAfter(jan)).toBe(true);
    expect(jan.isAfter(feb)).toBe(false);
  });

  it("genera secuencias inclusivas en rangeTo cruzando cambio de año y falla si end < start", () => {
    const start = YearMonth.parse("2026-11");
    const end = YearMonth.parse("2027-02");

    expect(start.rangeTo(end).map((ym) => ym.toString())).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);

    expect(start.rangeTo(start).map((ym) => ym.toString())).toEqual([
      "2026-11",
    ]);

    expect(() => end.rangeTo(start)).toThrow(ValidationError);
  });
});
