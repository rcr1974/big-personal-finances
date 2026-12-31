import { describe, expect, it } from "vitest";
import {
  formatIntegerWithDots,
  groupDigitsWithDots,
  normalizeOptionalZero,
  normalizeZero,
} from "@/shared/formatters/number";

describe("number formatters — agrupación lineal O(n) y normalización", () => {
  it("normaliza -0 a 0 positivo en normalizeZero y normalizeOptionalZero", () => {
    expect(Object.is(normalizeZero(-0), -0)).toBe(false);
    expect(normalizeZero(-0)).toBe(0);
    expect(normalizeZero(42)).toBe(42);
    expect(normalizeOptionalZero(null)).toBeNull();
    expect(Object.is(normalizeOptionalZero(-0), -0)).toBe(false);
    expect(normalizeOptionalZero(-0)).toBe(0);
  });

  it("agrupa dígitos con separador de miles en groupDigitsWithDots", () => {
    expect(groupDigitsWithDots("0")).toBe("0");
    expect(groupDigitsWithDots("42")).toBe("42");
    expect(groupDigitsWithDots("999")).toBe("999");
    expect(groupDigitsWithDots("1000")).toBe("1.000");
    expect(groupDigitsWithDots("12345")).toBe("12.345");
    expect(groupDigitsWithDots("123456")).toBe("123.456");
    expect(groupDigitsWithDots("1234567")).toBe("1.234.567");
  });

  it("agrupa cadenas muy largas en tiempo lineal O(n) sin backtracking", () => {
    const hugeDigits = "9".repeat(30_000);
    const startedAt = performance.now();
    const formatted = groupDigitsWithDots(hugeDigits);
    const elapsedMs = performance.now() - startedAt;

    expect(elapsedMs).toBeLessThan(50);
    expect(formatted.startsWith("999.999.")).toBe(true);
    expect(formatted.endsWith(".999")).toBe(true);
  });

  it("formatea enteros con formatIntegerWithDots manejando signos, decimales truncados y no finitos", () => {
    expect(formatIntegerWithDots(0)).toBe("0");
    expect(formatIntegerWithDots(-0)).toBe("0");
    expect(formatIntegerWithDots(1500)).toBe("1.500");
    expect(formatIntegerWithDots(-1234567)).toBe("-1.234.567");
    expect(formatIntegerWithDots(1500.89)).toBe("1.500");
    expect(formatIntegerWithDots(-1500.89)).toBe("-1.500");
    expect(formatIntegerWithDots(Number.NaN)).toBe("0");
    expect(formatIntegerWithDots(Number.POSITIVE_INFINITY)).toBe("0");
  });
});
