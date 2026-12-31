import { describe, expect, it } from "vitest";
import {
  getFieldRequirementBadgeVariant,
  splitHighlightSegments,
} from "@/ui/features/help/help-ui.helpers";

describe("help-ui.helpers", () => {
  describe("getFieldRequirementBadgeVariant", () => {
    it("mapea cada requisito de campo a la variante de badge esperada", () => {
      expect(getFieldRequirementBadgeVariant("Obligatorio")).toBe("brand");
      expect(getFieldRequirementBadgeVariant("Editable al vuelo")).toBe(
        "brand",
      );
      expect(getFieldRequirementBadgeVariant("Condicional")).toBe("warning");
      expect(getFieldRequirementBadgeVariant("Calculado")).toBe("positive");
      expect(getFieldRequirementBadgeVariant("Opcional")).toBe("neutral");
      expect(getFieldRequirementBadgeVariant("Filtro")).toBe("neutral");
      expect(getFieldRequirementBadgeVariant("Solo lectura")).toBe("neutral");
    });
  });

  describe("splitHighlightSegments", () => {
    it("devuelve un único segmento sin resaltar cuando la consulta está vacía o solo tiene tokens de 1 carácter", () => {
      expect(splitHighlightSegments("Patrimonio neto", "")).toEqual([
        { text: "Patrimonio neto", highlighted: false },
      ]);
      expect(splitHighlightSegments("Patrimonio neto", "   ")).toEqual([
        { text: "Patrimonio neto", highlighted: false },
      ]);
      expect(splitHighlightSegments("Patrimonio neto", "a")).toEqual([
        { text: "Patrimonio neto", highlighted: false },
      ]);
      expect(splitHighlightSegments("", "patrimonio")).toEqual([
        { text: "", highlighted: false },
      ]);
    });

    it("resalta coincidencias sin distinguir mayúsculas ni tildes preservando el texto original", () => {
      expect(
        splitHighlightSegments("Evolución patrimonial", "evolucion"),
      ).toEqual([
        { text: "Evolución", highlighted: true },
        { text: " patrimonial", highlighted: false },
      ]);
    });

    it("resalta múltiples tokens y múltiples apariciones en una misma frase", () => {
      expect(
        splitHighlightSegments(
          "Cierre mensual de liquidez y cierre anual",
          "cierre liquidez",
        ),
      ).toEqual([
        { text: "Cierre", highlighted: true },
        { text: " mensual de ", highlighted: false },
        { text: "liquidez", highlighted: true },
        { text: " y ", highlighted: false },
        { text: "cierre", highlighted: true },
        { text: " anual", highlighted: false },
      ]);
    });

    it("normaliza entradas descompuestas en NFD para evitar desfase de índices al resaltar", () => {
      const decomposedText = "Evolucio\u0301n patrimonial";
      expect(splitHighlightSegments(decomposedText, "evolucion")).toEqual([
        { text: "Evolución", highlighted: true },
        { text: " patrimonial", highlighted: false },
      ]);
    });
  });
});
