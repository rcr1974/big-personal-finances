import { describe, expect, it } from "vitest";
import {
  formatBpsToInput,
  formatBpsToPercent,
  formatBpsToPercentagePoints,
  formatDecimalPrice,
  formatKidHundredths,
  formatRatioToPercent,
  parseDecimalPriceInput,
  parsePercentInputToBps,
} from "@/shared/formatters/percent";

describe("formatRatioToPercent", () => {
  it("formatea ratios a porcentajes en es-ES", () => {
    expect(formatRatioToPercent(0.187)).toBe("18,7%");
    expect(formatRatioToPercent(0.187, { showSign: true })).toBe("+18,7%");
    expect(formatRatioToPercent(-0.032, { showSign: true })).toBe("-3,2%");
    expect(formatRatioToPercent(0.0174, { showSign: true, decimals: 2 })).toBe(
      "+1,74%",
    );
    expect(formatRatioToPercent(0)).toBe("0,0%");
    expect(formatRatioToPercent(0, { showSign: true })).toBe("0,0%");
    expect(formatRatioToPercent(-0.0001)).toBe("0,0%");
  });
});

describe("formatBpsToPercent", () => {
  it("devuelve N/D cuando bps es null", () => {
    expect(formatBpsToPercent(null)).toBe("N/D");
    expect(formatBpsToPercent(null, { showSign: true, decimals: 1 })).toBe(
      "N/D",
    );
  });

  it("formatea puntos básicos enteros en es-ES con 2 decimales por defecto", () => {
    expect(formatBpsToPercent(677)).toBe("6,77%");
    expect(formatBpsToPercent(677, { showSign: true })).toBe("+6,77%");
    expect(formatBpsToPercent(-1278)).toBe("-12,78%");
    expect(formatBpsToPercent(-1278, { showSign: true })).toBe("-12,78%");
    expect(formatBpsToPercent(0)).toBe("0,00%");
    expect(formatBpsToPercent(0, { showSign: true })).toBe("0,00%");
    expect(formatBpsToPercent(-10000)).toBe("-100,00%");
    expect(formatBpsToPercent(1000000, { showSign: true })).toBe("+10.000,00%");
  });

  it("soporta decimales configurables y evita -0,0%", () => {
    expect(formatBpsToPercent(2050, { showSign: true, decimals: 1 })).toBe(
      "+20,5%",
    );
    expect(formatBpsToPercent(-1278, { decimals: 1 })).toBe("-12,8%");
    expect(formatBpsToPercent(-2, { decimals: 1 })).toBe("0,0%");
    expect(formatBpsToPercent(1250, { showSign: true, decimals: 0 })).toBe(
      "+13%",
    );
    expect(formatBpsToPercent(-40, { decimals: 0 })).toBe("0%");
    expect(formatBpsToPercent(677, { decimals: 3 })).toBe("6,770%");
  });
});

describe("formatBpsToPercentagePoints", () => {
  it("devuelve N/D cuando bps es null o no finito", () => {
    expect(formatBpsToPercentagePoints(null)).toBe("N/D");
    expect(formatBpsToPercentagePoints(Number.NaN)).toBe("N/D");
  });

  it("formatea bps directamente en puntos porcentuales (pp) sin usar replace", () => {
    expect(formatBpsToPercentagePoints(677, { showSign: true })).toBe(
      "+6,77 pp",
    );
    expect(formatBpsToPercentagePoints(-125, { showSign: true })).toBe(
      "-1,25 pp",
    );
    expect(formatBpsToPercentagePoints(0, { showSign: true })).toBe("0,00 pp");
    expect(formatBpsToPercentagePoints(250, { decimals: 1 })).toBe("2,5 pp");
    expect(formatBpsToPercentagePoints(-40, { decimals: 0 })).toBe("0 pp");
  });
});

describe("parsePercentInputToBps", () => {
  it("parsea porcentajes en formato es-ES e internacional a bps enteros", () => {
    expect(parsePercentInputToBps("+6,62")).toBe(662);
    expect(parsePercentInputToBps("6,62%")).toBe(662);
    expect(parsePercentInputToBps("6.62")).toBe(662);
    expect(parsePercentInputToBps("-12,78")).toBe(-1278);
    expect(parsePercentInputToBps("\u221212,78%")).toBe(-1278);
    expect(parsePercentInputToBps("0")).toBe(0);
    expect(parsePercentInputToBps("-0,00")).toBe(0);
    expect(parsePercentInputToBps("12,345")).toBe(1235);
    expect(parsePercentInputToBps("-100")).toBe(-10000);
    expect(parsePercentInputToBps("+10.000,00%")).toBe(1000000);
    expect(parsePercentInputToBps("1,200.50")).toBe(120050);
  });

  it("devuelve null ante cadenas vacías, inválidas o fuera de rango", () => {
    expect(parsePercentInputToBps("")).toBeNull();
    expect(parsePercentInputToBps("   ")).toBeNull();
    expect(parsePercentInputToBps("%")).toBeNull();
    expect(parsePercentInputToBps("abc")).toBeNull();
    expect(parsePercentInputToBps("12,34,56")).toBeNull();
    expect(parsePercentInputToBps("-100,01")).toBeNull();
    expect(parsePercentInputToBps("10000,01")).toBeNull();
    expect(parsePercentInputToBps("--5")).toBeNull();
  });
});

describe("formatBpsToInput", () => {
  it("formatea bps para precargar inputs editables sin símbolo %", () => {
    expect(formatBpsToInput(null)).toBe("");
    expect(formatBpsToInput(662)).toBe("+6,62");
    expect(formatBpsToInput(1500, { showSign: false })).toBe("15,00");
    expect(formatBpsToInput(500, { showSign: false })).toBe("5,00");
    expect(formatBpsToInput(-1278)).toBe("-12,78");
    expect(formatBpsToInput(0)).toBe("0,00");
    expect(formatBpsToInput(125000)).toBe("+1.250,00");
  });
});

describe("formatKidHundredths", () => {
  it("devuelve N/D cuando el valor es null", () => {
    expect(formatKidHundredths(null)).toBe("N/D");
    expect(formatKidHundredths(null, { decimals: 1, showScale: false })).toBe(
      "N/D",
    );
  });

  it("formatea centésimas de KID en es-ES con aritmética entera", () => {
    expect(formatKidHundredths(382)).toBe("3,82 / 7");
    expect(formatKidHundredths(0)).toBe("0,00 / 7");
    expect(formatKidHundredths(700)).toBe("7,00 / 7");
    expect(formatKidHundredths(70, { decimals: 1 })).toBe("0,7 / 7");
    expect(formatKidHundredths(264, { decimals: 1 })).toBe("2,6 / 7");
    expect(formatKidHundredths(265, { decimals: 1 })).toBe("2,7 / 7");
    expect(formatKidHundredths(600, { decimals: 1 })).toBe("6,0 / 7");
    expect(formatKidHundredths(382, { showScale: false })).toBe("3,82");
  });
});

describe("formatDecimalPrice", () => {
  it("devuelve N/D cuando el precio es null o vacío", () => {
    expect(formatDecimalPrice(null)).toBe("N/D");
    expect(formatDecimalPrice("")).toBe("N/D");
    expect(formatDecimalPrice("   ")).toBe("N/D");
  });

  it("formatea decimales exactos en formato es-ES con separador de miles sobre cadenas sin parseFloat", () => {
    expect(formatDecimalPrice("217.572")).toBe("217,572");
    expect(formatDecimalPrice("1217.572")).toBe("1.217,572");
    expect(formatDecimalPrice("1234567.890123")).toBe("1.234.567,890123");
    expect(formatDecimalPrice("1217.50")).toBe("1.217,50");
    expect(formatDecimalPrice("1000")).toBe("1.000");
    expect(formatDecimalPrice("0.000125")).toBe("0,000125");
    expect(formatDecimalPrice("00217.5")).toBe("217,5");
  });
});

describe("parseDecimalPriceInput", () => {
  it("parsea precios decimales positivos en es-ES e internacional sin parseFloat", () => {
    expect(parseDecimalPriceInput("217,572")).toBe("217.572");
    expect(parseDecimalPriceInput("217.572")).toBe("217.572");
    expect(parseDecimalPriceInput("1.217,572")).toBe("1217.572");
    expect(parseDecimalPriceInput("1,217.572")).toBe("1217.572");
    expect(parseDecimalPriceInput("1000")).toBe("1000");
    expect(parseDecimalPriceInput("00217,50")).toBe("217.50");
    expect(parseDecimalPriceInput("0,000125")).toBe("0.000125");
  });

  it("devuelve null ante valores vacíos, cero, negativos, porcentaje o más de 6 decimales", () => {
    expect(parseDecimalPriceInput("")).toBeNull();
    expect(parseDecimalPriceInput("   ")).toBeNull();
    expect(parseDecimalPriceInput("0")).toBeNull();
    expect(parseDecimalPriceInput("0,00")).toBeNull();
    expect(parseDecimalPriceInput("-10,5")).toBeNull();
    expect(parseDecimalPriceInput("+10,5")).toBeNull();
    expect(parseDecimalPriceInput("10,5%")).toBeNull();
    expect(parseDecimalPriceInput("1,1234567")).toBeNull();
    expect(parseDecimalPriceInput("abc")).toBeNull();
    expect(parseDecimalPriceInput("1".repeat(16))).toBeNull();
  });

  it("formatea cadenas largas en tiempo lineal O(N) sin backtracking", () => {
    const hugeDigits = "9".repeat(20_000);
    const startedAt = performance.now();
    const formatted = formatDecimalPrice(hugeDigits);
    const elapsedMs = performance.now() - startedAt;

    expect(elapsedMs).toBeLessThan(50);
    expect(formatted.startsWith("99.999.")).toBe(true);
  });

  it("maneja valores no finitos y entradas sobredimensionadas de forma segura", () => {
    expect(formatRatioToPercent(Number.NaN)).toBe("N/D");
    expect(formatRatioToPercent(Number.POSITIVE_INFINITY)).toBe("N/D");
    expect(formatBpsToPercent(Number.NaN)).toBe("N/D");
    expect(formatBpsToPercent(Number.POSITIVE_INFINITY)).toBe("N/D");
    expect(formatKidHundredths(Number.NaN)).toBe("N/D");
    expect(parsePercentInputToBps("1".repeat(200))).toBeNull();
    expect(parseDecimalPriceInput("1".repeat(200))).toBeNull();
  });
});
