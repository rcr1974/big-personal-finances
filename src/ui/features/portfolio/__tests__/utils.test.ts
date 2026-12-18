import { describe, expect, it } from "vitest";
import {
  computeInformativeTotalCents,
  normalizeInfoUnitsInput,
} from "@/ui/features/portfolio/utils";

describe("portfolio utils", () => {
  describe("normalizeInfoUnitsInput", () => {
    it("recorta espacios, convierte coma decimal a punto y devuelve null si queda vacío", () => {
      expect(normalizeInfoUnitsInput("  12,3456  ")).toBe("12.3456");
      expect(normalizeInfoUnitsInput("10.5")).toBe("10.5");
      expect(normalizeInfoUnitsInput("   ")).toBeNull();
      expect(normalizeInfoUnitsInput("")).toBeNull();
    });
  });

  describe("computeInformativeTotalCents", () => {
    it("calcula el producto redondeado exactamente al céntimo más cercano sin drift binario", () => {
      // 10.5 * 123,45 € = 1.296,225 € -> 1.296,23 € (129623 céntimos)
      expect(computeInformativeTotalCents("10.5", 12345)).toBe(129623);
      // Acepta coma decimal en UI
      expect(computeInformativeTotalCents("10,5", 12345)).toBe(129623);
      // Evita imprecisión IEEE-754 (0.1 * 300 = 30, 0.29 * 100 = 29)
      expect(computeInformativeTotalCents("0.1", 300)).toBe(30);
      expect(computeInformativeTotalCents("0.29", 100)).toBe(29);
      // Hasta 8 decimales con redondeo half-up exacto
      expect(computeInformativeTotalCents("312,5", 10272)).toBe(3210000);
      expect(computeInformativeTotalCents("1.00000001", 100)).toBe(100);
      expect(computeInformativeTotalCents("0.005", 100)).toBe(1);
      expect(computeInformativeTotalCents("0.00499999", 100)).toBe(0);
      // Entero sin decimales
      expect(computeInformativeTotalCents("25", 4000)).toBe(100000);
      // Cero unidades o precio cero
      expect(computeInformativeTotalCents("0", 12345)).toBe(0);
      expect(computeInformativeTotalCents("10.5", 0)).toBe(0);
    });

    it("devuelve null ante entradas vacías o inválidas", () => {
      expect(computeInformativeTotalCents("", 12345)).toBeNull();
      expect(computeInformativeTotalCents("   ", 12345)).toBeNull();
      expect(computeInformativeTotalCents("10.5", null)).toBeNull();
      expect(computeInformativeTotalCents("-5", 1000)).toBeNull();
      expect(computeInformativeTotalCents("abc", 1000)).toBeNull();
      expect(computeInformativeTotalCents("1.234567891", 1000)).toBeNull();
      expect(computeInformativeTotalCents("10.5", -100)).toBeNull();
      expect(computeInformativeTotalCents("10.5", 12.5)).toBeNull();
    });
  });
});
