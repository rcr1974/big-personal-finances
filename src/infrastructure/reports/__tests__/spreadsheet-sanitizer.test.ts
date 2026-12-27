import { describe, expect, it } from "vitest";
import {
  buildLedgerFilename,
  sanitizeSheetName,
  sanitizeSpreadsheetText,
} from "../spreadsheet-sanitizer";

describe("spreadsheet-sanitizer (OWASP CWE-1236)", () => {
  describe("sanitizeSpreadsheetText", () => {
    it("neutraliza celdas que empiezan por caracteres de fórmula (=, +, -, @, \\t, \\r)", () => {
      expect(sanitizeSpreadsheetText("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
      expect(sanitizeSpreadsheetText('+HYPERLINK("http://evil")')).toBe(
        '\'+HYPERLINK("http://evil")',
      );
      expect(sanitizeSpreadsheetText("-2+3")).toBe("'-2+3");
      expect(sanitizeSpreadsheetText("@SUM(A1)")).toBe("'@SUM(A1)");
      expect(sanitizeSpreadsheetText("\t=1+1")).toBe("'\t=1+1");
      expect(sanitizeSpreadsheetText("\r=1+1")).toBe("'\r=1+1");
      expect(sanitizeSpreadsheetText("\ttexto tabulado")).toBe(
        "'\ttexto tabulado",
      );
      expect(sanitizeSpreadsheetText("\rtexto retorno")).toBe(
        "'\rtexto retorno",
      );
    });

    it("neutraliza fórmulas precedidas por espacios o saltos de línea iniciales", () => {
      expect(sanitizeSpreadsheetText("  =cmd|' /C calc'!A0")).toBe(
        "'  =cmd|' /C calc'!A0",
      );
      expect(sanitizeSpreadsheetText("   +1+1")).toBe("'   +1+1");
      expect(sanitizeSpreadsheetText("\n=1+1")).toBe("'\n=1+1");
      expect(sanitizeSpreadsheetText("  -100")).toBe("'  -100");
      expect(sanitizeSpreadsheetText("  @A1")).toBe("'  @A1");
    });

    it("preserva intactos textos normales, guiones internos y cadenas vacías", () => {
      expect(sanitizeSpreadsheetText("Cuenta Nómina ING")).toBe(
        "Cuenta Nómina ING",
      );
      expect(sanitizeSpreadsheetText("Fondo 50/50 - Global")).toBe(
        "Fondo 50/50 - Global",
      );
      expect(sanitizeSpreadsheetText("ISIN IE00B03HD191")).toBe(
        "ISIN IE00B03HD191",
      );
      expect(sanitizeSpreadsheetText("")).toBe("");
    });

    it("elimina caracteres NUL antes de comprobar fórmula", () => {
      expect(sanitizeSpreadsheetText("\u0000=SUM(A1)")).toBe("'=SUM(A1)");
      expect(sanitizeSpreadsheetText("Cuenta\u0000Nómina")).toBe(
        "CuentaNómina",
      );
    });
  });

  describe("sanitizeSheetName", () => {
    it("mantiene nombres válidos de hasta 31 caracteres", () => {
      expect(sanitizeSheetName("Resumen")).toBe("Resumen");
      expect(sanitizeSheetName("Cubos y rebalanceo")).toBe(
        "Cubos y rebalanceo",
      );
    });

    it("elimina caracteres prohibidos por Excel, NUL, comillas externas y trunca a 31 caracteres", () => {
      expect(sanitizeSheetName("Hoja:[*]?/\\test")).toBe("Hoja test");
      expect(sanitizeSheetName("'Mi hoja'")).toBe("Mi hoja");
      expect(sanitizeSheetName("\u0000Datos\u0000")).toBe("Datos");
      const longName = "Nombre de pestaña excesivamente largo para Excel";
      const sanitized = sanitizeSheetName(longName);
      expect(sanitized.length).toBeLessThanOrEqual(31);
      expect(sanitized).toBe("Nombre de pestaña excesivamente");
    });

    it("usa fallback 'Hoja' si queda vacío tras sanitizar", () => {
      expect(sanitizeSheetName("   ")).toBe("Hoja");
      expect(sanitizeSheetName("[]:*?/\\''")).toBe("Hoja");
    });
  });

  describe("buildLedgerFilename", () => {
    it("construye el nombre ASCII seguro fintrack-libro-contable-YYYY-MM.xlsx", () => {
      expect(buildLedgerFilename("2026-06")).toBe(
        "fintrack-libro-contable-2026-06.xlsx",
      );
      expect(buildLedgerFilename("2025-12")).toBe(
        "fintrack-libro-contable-2025-12.xlsx",
      );
    });

    it("rechaza meses inválidos o intentos de inyección de cabeceras", () => {
      expect(() => buildLedgerFilename("2026-13")).toThrow();
      expect(() => buildLedgerFilename('2026-06"; evil=1')).toThrow();
      expect(() => buildLedgerFilename("../2026-06")).toThrow();
    });
  });
});
