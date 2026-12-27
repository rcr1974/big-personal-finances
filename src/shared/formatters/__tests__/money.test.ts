import { describe, expect, it } from "vitest";
import {
  formatCentsCompactEur,
  formatCentsToEur,
  parseEurInputToCents,
} from "@/shared/formatters/money";

describe("formatCentsToEur", () => {
  it("formatea cero y cantidades positivas en es-ES con separador de miles", () => {
    expect(formatCentsToEur(0)).toBe("0,00 €");
    expect(formatCentsToEur(125000)).toBe("1.250,00 €");
    expect(formatCentsToEur(14285000)).toBe("142.850,00 €");
    expect(formatCentsToEur(5)).toBe("0,05 €");
  });

  it("formatea cantidades negativas", () => {
    expect(formatCentsToEur(-450)).toBe("-4,50 €");
    expect(formatCentsToEur(-125050)).toBe("-1.250,50 €");
  });

  it("añade signo positivo solo cuando showSign es true y el valor es positivo", () => {
    expect(formatCentsToEur(1230, { showSign: true })).toBe("+12,30 €");
    expect(formatCentsToEur(0, { showSign: true })).toBe("0,00 €");
    expect(formatCentsToEur(-450, { showSign: true })).toBe("-4,50 €");
  });
});

describe("formatCentsCompactEur", () => {
  it("formatea valores compactos para ejes Y de Recharts", () => {
    expect(formatCentsCompactEur(0)).toBe("0 €");
    expect(formatCentsCompactEur(50000)).toBe("500 €");
    expect(formatCentsCompactEur(1500000)).toBe("15k €");
    expect(formatCentsCompactEur(14000000)).toBe("140k €");
    expect(formatCentsCompactEur(1550000)).toBe("15,5k €");
    expect(formatCentsCompactEur(-2000000)).toBe("-20k €");
    expect(formatCentsCompactEur(120000000)).toBe("1,2M €");
  });
});

describe("parseEurInputToCents", () => {
  it("parsea entradas válidas en formato es-ES sin usar coma flotante", () => {
    expect(parseEurInputToCents("1.250,50")).toBe(125050);
    expect(parseEurInputToCents("1250,5")).toBe(125050);
    expect(parseEurInputToCents("19,99")).toBe(1999);
    expect(parseEurInputToCents("-4,5")).toBe(-450);
    expect(parseEurInputToCents("-4,50")).toBe(-450);
    expect(parseEurInputToCents("0")).toBe(0);
    expect(parseEurInputToCents("0,00")).toBe(0);
    expect(parseEurInputToCents("+12,30")).toBe(1230);
    expect(parseEurInputToCents("142.850,00 €")).toBe(14285000);
    expect(parseEurInputToCents(" 1.250 ")).toBe(125000);
  });

  it("evita -0 al parsear cero negativo", () => {
    const parsed = parseEurInputToCents("-0,00");
    expect(parsed).toBe(0);
    expect(Object.is(parsed, -0)).toBe(false);
  });

  it("rechaza cadenas vacías o con formato inválido", () => {
    expect(parseEurInputToCents("")).toBeNull();
    expect(parseEurInputToCents("   ")).toBeNull();
    expect(parseEurInputToCents("abc")).toBeNull();
    expect(parseEurInputToCents("12,345")).toBeNull();
    expect(parseEurInputToCents("12,")).toBeNull();
    expect(parseEurInputToCents("1.2.3")).toBeNull();
    expect(parseEurInputToCents("--5")).toBeNull();
  });

  it("resiste entradas no finitas y cadenas muy largas en tiempo lineal O(n)", () => {
    expect(formatCentsToEur(Number.NaN)).toBe("0,00 €");
    expect(formatCentsToEur(Number.POSITIVE_INFINITY)).toBe("0,00 €");
    expect(formatCentsCompactEur(Number.NaN)).toBe("0 €");
    expect(formatCentsCompactEur(Number.NEGATIVE_INFINITY)).toBe("0 €");

    const hugeSpaces = `${" ".repeat(20_000)}€${" ".repeat(20_000)}`;
    const startedAt = performance.now();
    expect(parseEurInputToCents(hugeSpaces)).toBeNull();
    expect(performance.now() - startedAt).toBeLessThan(50);
  });
});
