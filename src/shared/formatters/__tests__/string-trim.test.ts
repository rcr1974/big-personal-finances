import { describe, expect, it } from "vitest";
import {
  trimCharFromEnds,
  trimTrailingChar,
  trimTrailingDecimalZeros,
} from "@/shared/formatters/string-trim";

describe("string-trim helpers (O(N) sin regex de backtracking)", () => {
  it("recorta un carácter solo al inicio y al final con trimCharFromEnds", () => {
    expect(trimCharFromEnds("'''Hoja'''", "'")).toBe("Hoja");
    expect(trimCharFromEnds("___slug_interno___", "_")).toBe("slug_interno");
    expect(trimCharFromEnds("''''", "'")).toBe("");
    expect(trimCharFromEnds("sin_bordes", "'")).toBe("sin_bordes");
  });

  it("recorta caracteres repetidos al final con trimTrailingChar", () => {
    expect(trimTrailingChar("slug___", "_")).toBe("slug");
    expect(trimTrailingChar("125000", "0")).toBe("125");
    expect(trimTrailingChar("0000", "0")).toBe("");
    expect(trimTrailingChar("abc", "_")).toBe("abc");
  });

  it("elimina ceros decimales y punto sobrante con trimTrailingDecimalZeros", () => {
    expect(trimTrailingDecimalZeros("123.450000")).toBe("123.45");
    expect(trimTrailingDecimalZeros("123.000000")).toBe("123");
    expect(trimTrailingDecimalZeros("100")).toBe("100");
    expect(trimTrailingDecimalZeros("0.000120")).toBe("0.00012");
  });

  it("devuelve el texto sin cambios si char no es un único carácter o value está vacío", () => {
    expect(trimCharFromEnds("''abc''", "")).toBe("''abc''");
    expect(trimCharFromEnds("''abc''", "''")).toBe("''abc''");
    expect(trimCharFromEnds("", "'")).toBe("");
    expect(trimTrailingChar("abc__", "")).toBe("abc__");
    expect(trimTrailingChar("abc__", "__")).toBe("abc__");
    expect(trimTrailingChar("", "_")).toBe("");
  });

  it("ejecuta en tiempo lineal ante cadenas largas repetitivas", () => {
    const huge = `'${"'".repeat(50_000)}a${"'".repeat(50_000)}`;
    const startedAt = performance.now();
    expect(trimCharFromEnds(huge, "'")).toBe("a");
    expect(performance.now() - startedAt).toBeLessThan(50);
  });
});
