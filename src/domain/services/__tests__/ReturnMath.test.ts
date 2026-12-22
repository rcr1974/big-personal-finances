import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_EUR_SEED } from "@/domain/services/DefaultBenchmarkSeed";
import { ReturnMath } from "@/domain/services/ReturnMath";

describe("ReturnMath (dominio puro, cero parseFloat)", () => {
  describe("parsePercentToBps", () => {
    it("parsea porcentajes en formato español e inglés con signo y separadores de miles", () => {
      expect(ReturnMath.parsePercentToBps("+12,34%")).toBe(1234);
      expect(ReturnMath.parsePercentToBps("-12,78%")).toBe(-1278);
      expect(ReturnMath.parsePercentToBps("6,77 %")).toBe(677);
      expect(ReturnMath.parsePercentToBps("-0,31")).toBe(-31);
      expect(ReturnMath.parsePercentToBps("12.34%")).toBe(1234);
      expect(ReturnMath.parsePercentToBps("-2.45")).toBe(-245);
      expect(ReturnMath.parsePercentToBps("5,5%")).toBe(550);
      expect(ReturnMath.parsePercentToBps("-1.2")).toBe(-120);
      expect(ReturnMath.parsePercentToBps("10")).toBe(1000);
      expect(ReturnMath.parsePercentToBps("0")).toBe(0);
      expect(ReturnMath.parsePercentToBps("−4,11%")).toBe(-411);
      expect(ReturnMath.parsePercentToBps("+1.234,56%")).toBe(123456);
      expect(ReturnMath.parsePercentToBps("1,234.56%")).toBe(123456);
    });

    it("normaliza -0,00% a 0 positivo y respeta límites exactos [-10000, 1000000]", () => {
      const zero = ReturnMath.parsePercentToBps("-0,00%");
      expect(zero).toBe(0);
      expect(Object.is(zero, -0)).toBe(false);

      expect(ReturnMath.parsePercentToBps("-100%")).toBe(-10000);
      expect(ReturnMath.parsePercentToBps("-100,00%")).toBe(-10000);
      expect(ReturnMath.parsePercentToBps("+10.000,00%")).toBe(1000000);
      expect(ReturnMath.parsePercentToBps("10000")).toBe(1000000);
    });

    it("redondea half-away-from-zero cuando hay más de 2 decimales", () => {
      expect(ReturnMath.parsePercentToBps("12,345%")).toBe(1235);
      expect(ReturnMath.parsePercentToBps("-12,345%")).toBe(-1235);
      expect(ReturnMath.parsePercentToBps("12,344%")).toBe(1234);
      expect(ReturnMath.parsePercentToBps("-12,344%")).toBe(-1234);
      expect(ReturnMath.parsePercentToBps("0,005%")).toBe(1);
      expect(ReturnMath.parsePercentToBps("-0,005%")).toBe(-1);
    });

    it("rechaza valores vacíos, N/D, malformados o fuera de rango con ValidationError", () => {
      const invalidInputs = [
        "",
        "   ",
        "N/D",
        "-",
        "abc",
        "--5%",
        "12,34,56%",
        "1.23,45%",
        "1,23.45%",
        "-100,01%",
        "10000,01%",
        "12%%",
      ];

      for (const raw of invalidInputs) {
        expect(() => ReturnMath.parsePercentToBps(raw)).toThrow(
          ValidationError,
        );
      }
    });
  });

  describe("calculateCagrBps", () => {
    it("devuelve null cuando no hay años con dato o existe una pérdida total de -100%", () => {
      expect(ReturnMath.calculateCagrBps([])).toBeNull();
      expect(ReturnMath.calculateCagrBps([-10000])).toBeNull();
      expect(ReturnMath.calculateCagrBps([1500, -10000, 2000])).toBeNull();
    });

    it("devuelve el valor exacto para 1 año y calcula CAGR compuesto para varios años", () => {
      expect(ReturnMath.calculateCagrBps([677])).toBe(677);
      expect(ReturnMath.calculateCagrBps([-1278])).toBe(-1278);
      expect(ReturnMath.calculateCagrBps([0])).toBe(0);

      expect(ReturnMath.calculateCagrBps([1000, 1000])).toBe(1000);

      const breakEven = ReturnMath.calculateCagrBps([10000, -5000]);
      expect(breakEven).toBe(0);
      expect(Object.is(breakEven, -0)).toBe(false);

      // MSCI World EUR 2018–2025 (8 años) -> +11,85% (1185 bps)
      const msci2018To2025 = MSCI_WORLD_EUR_SEED.annualReturns
        .filter((entry) => entry.year >= 2018 && entry.year <= 2025)
        .map((entry) => entry.returnBps);
      expect(ReturnMath.calculateCagrBps(msci2018To2025)).toBe(1185);

      // Serie completa MSCI World EUR 2001–2025 (25 años)
      const msciFull = MSCI_WORLD_EUR_SEED.annualReturns.map(
        (entry) => entry.returnBps,
      );
      const fullCagr = ReturnMath.calculateCagrBps(msciFull);
      expect(fullCagr).not.toBeNull();
      expect(Number.isInteger(fullCagr)).toBe(true);
      expect(fullCagr).toBe(622);
    });
  });

  describe("calculateBase100ByYear (Opción A: base 100 al inicio de cada tramo contiguo)", () => {
    it("acumula desde base 100 aplicando la rentabilidad del primer año y los años contiguos", () => {
      const result = ReturnMath.calculateBase100ByYear(
        [2021, 2022, 2023],
        new Map<number, number | null>([
          [2021, 1000],
          [2022, 2000],
          [2023, -500],
        ]),
      );

      expect(result).toEqual({
        "2021": 110,
        "2022": 132,
        "2023": 125.4,
      });
    });

    it("mantiene null en años iniciales N/D y arranca en base 100 en el primer año con dato", () => {
      const result = ReturnMath.calculateBase100ByYear(
        [2020, 2021, 2022, 2023],
        new Map<number, number | null>([
          [2020, null],
          [2021, null],
          [2022, 1000],
          [2023, -1000],
        ]),
      );

      expect(result).toEqual({
        "2020": null,
        "2021": null,
        "2022": 110,
        "2023": 99,
      });
    });

    it("devuelve null ante huecos N/D sin interpolar y reinicia base 100 en el siguiente tramo contiguo", () => {
      const result = ReturnMath.calculateBase100ByYear(
        [2021, 2022, 2023, 2024, 2025],
        new Map<number, number | null>([
          [2021, 1000],
          [2022, 2000],
          [2023, null],
          [2024, 500],
          [2025, 1000],
        ]),
      );

      expect(result).toEqual({
        "2021": 110,
        "2022": 132,
        "2023": null,
        "2024": 105,
        "2025": 115.5,
      });
    });

    it("reinicia base 100 si los años de la serie no son calendario-contiguos y maneja pérdida -100%", () => {
      const nonContiguous = ReturnMath.calculateBase100ByYear(
        [2021, 2023],
        new Map<number, number | null>([
          [2021, 1000],
          [2023, 500],
        ]),
      );
      expect(nonContiguous).toEqual({
        "2021": 110,
        "2023": 105,
      });

      const totalLoss = ReturnMath.calculateBase100ByYear(
        [2021, 2022, 2023],
        new Map<number, number | null>([
          [2021, 1000],
          [2022, -10000],
          [2023, 2000],
        ]),
      );
      expect(totalLoss).toEqual({
        "2021": 110,
        "2022": 0,
        "2023": 0,
      });

      const allMissing = ReturnMath.calculateBase100ByYear(
        [2024, 2025],
        new Map<number, number | null>(),
      );
      expect(allMissing).toEqual({
        "2024": null,
        "2025": null,
      });

      // Desbordamiento extremo (>155 años consecutivos a +10.000%) -> null en lugar de Infinity
      const extremeYears = Array.from({ length: 165 }, (_, i) => 1900 + i);
      const extremeMap = new Map<number, number | null>(
        extremeYears.map((y) => [y, 1_000_000]),
      );
      const extremeRes = ReturnMath.calculateBase100ByYear(
        extremeYears,
        extremeMap,
      );
      for (const value of Object.values(extremeRes)) {
        if (value !== null) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
      expect(Object.values(extremeRes).includes(null)).toBe(true);
    });
  });

  describe("parseDecimalPriceToText", () => {
    it("normaliza precios decimales en formato español e inglés a texto positivo con punto", () => {
      expect(ReturnMath.parseDecimalPriceToText("217,572")).toBe("217.572");
      expect(ReturnMath.parseDecimalPriceToText("1.217,572")).toBe("1217.572");
      expect(ReturnMath.parseDecimalPriceToText("1,217.572")).toBe("1217.572");
      expect(ReturnMath.parseDecimalPriceToText("217.572")).toBe("217.572");
      expect(ReturnMath.parseDecimalPriceToText("1.234.567")).toBe("1234567");
      expect(ReturnMath.parseDecimalPriceToText("00217,50")).toBe("217.50");
      expect(ReturnMath.parseDecimalPriceToText("0,000125")).toBe("0.000125");
    });

    it("rechaza precios vacíos, cero, negativos, malformados o con más de 6 decimales", () => {
      const invalidPrices = [
        "",
        "   ",
        "0",
        "0,00",
        "0.000000",
        "-217,572",
        "+217,572",
        "217,572%",
        "217,1234567",
        "1.23,45",
        "1,23.45",
        "N/D",
        "-",
        "abc",
        "1".repeat(16),
      ];

      for (const raw of invalidPrices) {
        expect(() => ReturnMath.parseDecimalPriceToText(raw)).toThrow(
          ValidationError,
        );
      }
    });
  });

  describe("deriveReturnBpsFromPrices", () => {
    it("deriva exactamente % var. en bps entre dos precios contiguos con BigInt (sin parseFloat)", () => {
      // Caso Investing.com: Nov 224.255 -> Dic 217.572 => -2,98009% -> -298 bps
      expect(
        ReturnMath.deriveReturnBpsFromPrices("224.255", "217.572"),
      ).toBe(-298);
      // Subida exacta +10,00%
      expect(ReturnMath.deriveReturnBpsFromPrices("100", "110")).toBe(1000);
      // Sin cambio -> 0 positivo
      const flat = ReturnMath.deriveReturnBpsFromPrices("217.572", "217.572");
      expect(flat).toBe(0);
      expect(Object.is(flat, -0)).toBe(false);
      // Redondeo half-away-from-zero: +0,005% -> +1 bps, -0,005% -> -1 bps
      expect(ReturnMath.deriveReturnBpsFromPrices("20000", "20001")).toBe(1);
      expect(ReturnMath.deriveReturnBpsFromPrices("20000", "19999")).toBe(-1);
      // Gran precisión 6 decimales
      expect(
        ReturnMath.deriveReturnBpsFromPrices("1.000000", "1.123456"),
      ).toBe(1235);
    });

    it("devuelve null si el precio es inválido, <= 0 o la variación supera +10.000%", () => {
      expect(ReturnMath.deriveReturnBpsFromPrices("0", "100")).toBeNull();
      expect(ReturnMath.deriveReturnBpsFromPrices("100", "0")).toBeNull();
      expect(ReturnMath.deriveReturnBpsFromPrices("1", "102")).toBeNull(); // +10.100% > max
    });
  });

  describe("compoundMonthlyReturnsToAnnualBps", () => {
    it("calcula el compuesto anual exacto de 12 meses completos en bps con BigInt", () => {
      // 12 meses de +1,00% => (1.01^12 - 1) = 12,682503% => 1268 bps
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps(Array(12).fill(100)),
      ).toBe(1268);

      // 12 meses de 0% => 0 positivo
      const flat = ReturnMath.compoundMonthlyReturnsToAnnualBps(
        Array(12).fill(0),
      );
      expect(flat).toBe(0);
      expect(Object.is(flat, -0)).toBe(false);

      // Mezcla realista con positivos y negativos
      // (1.02 * 0.99 * 1.03 * 0.98 * 1.01 * 1.00 * 1.04 * 0.97 * 1.02 * 0.99 * 1.03 * 1.01) - 1
      // = 1.09098575... - 1 => +9,10% => 910 bps
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps([
          200, -100, 300, -200, 100, 0, 400, -300, 200, -100, 300, 100,
        ]),
      ).toBe(910);

      // Pérdida total en un mes (-100,00%) => -10000 bps
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps([
          100, 100, -10000, 500, 0, 0, 0, 0, 0, 0, 0, 0,
        ]),
      ).toBe(-10000);
    });

    it("devuelve null cuando faltan meses (< 12), sobran (> 12) o hay bps fuera de rango", () => {
      expect(ReturnMath.compoundMonthlyReturnsToAnnualBps([])).toBeNull();
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps(Array(11).fill(100)),
      ).toBeNull();
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps(Array(13).fill(100)),
      ).toBeNull();
      expect(
        ReturnMath.compoundMonthlyReturnsToAnnualBps([
          ...Array(11).fill(0),
          -10001,
        ]),
      ).toBeNull();
    });
  });
});
