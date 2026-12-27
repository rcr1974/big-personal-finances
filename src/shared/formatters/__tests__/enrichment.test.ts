import { describe, expect, it } from "vitest";
import {
  formatAumMillions,
  formatHundredthsRatio,
} from "@/shared/formatters";

describe("Formateadores de enriquecimiento (Spec 19 — S49)", () => {
  describe("formatHundredthsRatio", () => {
    it("formatea centésimas enteras en formato español con sufijo 'x'", () => {
      expect(formatHundredthsRatio(2145)).toBe("21,45x");
      expect(formatHundredthsRatio(320)).toBe("3,20x");
      expect(formatHundredthsRatio(0)).toBe("0,00x");
      expect(formatHundredthsRatio(5)).toBe("0,05x");
      expect(formatHundredthsRatio(105000)).toBe("1.050,00x");
    });

    it("permite personalizar sufijo y devuelve N/D para null o valores negativos", () => {
      expect(formatHundredthsRatio(2145, { suffix: "" })).toBe("21,45");
      expect(formatHundredthsRatio(null)).toBe("N/D");
      expect(formatHundredthsRatio(-10)).toBe("N/D");
    });
  });

  describe("formatAumMillions", () => {
    it("formatea millones enteros con separador de miles es-ES y símbolo de divisa", () => {
      expect(formatAumMillions(29450, "EUR")).toBe("29.450 M€");
      expect(formatAumMillions(125000, "usd")).toBe("125.000 M$");
      expect(formatAumMillions(8400, "GBP")).toBe("8.400 M£");
      expect(formatAumMillions(1500, "CHF")).toBe("1.500 M CHF");
      expect(formatAumMillions(500, null)).toBe("500 M");
      expect(formatAumMillions(0, "EUR")).toBe("0 M€");
    });

    it("devuelve N/D para null o valores negativos", () => {
      expect(formatAumMillions(null, "EUR")).toBe("N/D");
      expect(formatAumMillions(-1, "EUR")).toBe("N/D");
    });
  });
});
