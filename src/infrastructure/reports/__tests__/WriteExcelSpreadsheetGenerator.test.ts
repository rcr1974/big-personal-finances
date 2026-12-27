import { describe, expect, it } from "vitest";
import type { SpreadsheetWorkbook } from "@/domain/ports/SpreadsheetGenerator";
import { WriteExcelSpreadsheetGenerator } from "../WriteExcelSpreadsheetGenerator";
import {
  extractXlsxXmlEntries,
  hasValidZipSignature,
} from "./xlsx-test-helpers";

describe("WriteExcelSpreadsheetGenerator", () => {
  it("genera un binario XLSX válido con cabeceras fijas, números negativos intactos, formatos europeos, fechas nativas y fórmulas neutralizadas", async () => {
    const generator = new WriteExcelSpreadsheetGenerator();

    const workbook: SpreadsheetWorkbook = {
      sheets: [
        {
          name: "Resumen:2026/06",
          columns: [
            { header: "Concepto", width: 28 },
            { header: "Importe", width: 18 },
            { header: "Peso BPS", width: 14 },
            { header: "Ratio", width: 14 },
            { header: "Entero", width: 12 },
            { header: "KID", width: 10 },
            { header: "Participaciones", width: 16 },
            { header: "Fecha", width: 14 },
            { header: "Cerrado", width: 12 },
          ],
          stickyRowsCount: 1,
          rows: [
            {
              cells: [
                { kind: "string", value: '=HYPERLINK("http://evil")' },
                { kind: "currency_cents", cents: -125_050 },
                { kind: "bps_percent", bps: -350 },
                { kind: "ratio_percent", ratio: 0.1234 },
                { kind: "integer", value: 42 },
                { kind: "kid_hundredths", hundredths: 375 },
                { kind: "decimal_text", value: "12.3456" },
                { kind: "date_iso", isoDate: "2026-06-15" },
                { kind: "boolean_es", value: true },
              ],
            },
            {
              kind: "total",
              cells: [
                { kind: "string", value: "Total normal" },
                { kind: "currency_cents", cents: 250_000 },
                { kind: "bps_percent", bps: null },
                { kind: "ratio_percent", ratio: null },
                { kind: "integer", value: null },
                { kind: "kid_hundredths", hundredths: null },
                { kind: "decimal_text", value: null },
                { kind: "date_iso", isoDate: null },
                { kind: "boolean_es", value: false },
              ],
            },
          ],
        },
        {
          name: "Segunda Hoja",
          columns: [{ header: "Texto", width: 20 }],
          rows: [
            {
              cells: [{ kind: "string", value: "+1+1" }],
            },
          ],
        },
      ],
    };

    const bytes = await generator.generate(workbook);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(hasValidZipSignature(bytes)).toBe(true);

    const entries = extractXlsxXmlEntries(bytes);
    const workbookXml = entries.get("xl/workbook.xml") ?? "";
    const stylesXml = entries.get("xl/styles.xml") ?? "";
    const sheet1Xml = entries.get("xl/worksheets/sheet1.xml") ?? "";
    const sheet2Xml = entries.get("xl/worksheets/sheet2.xml") ?? "";
    const sharedStringsXml = entries.get("xl/sharedStrings.xml") ?? "";

    // 1. Nombres de pestañas sanitizados (sin : ni /)
    expect(workbookXml).toContain('name="Resumen 2026 06"');
    expect(workbookXml).toContain('name="Segunda Hoja"');

    // 2. Cabeceras fijas (stickyRowsCount: 1)
    expect(sheet1Xml).toContain('ySplit="1"');
    expect(sheet1Xml).toContain('state="frozen"');

    // 3. Formatos numéricos y de fecha registrados en styles.xml
    //    (ECMA-376 built-in: numFmtId=10 -> 0.00%, numFmtId=3 -> #,##0, numFmtId=2 -> 0.00)
    expect(stylesXml).toContain('#,##0.00&quot; €&quot;');
    expect(stylesXml).toContain('numFmtId="10"');
    expect(stylesXml).toContain('numFmtId="3"');
    expect(stylesXml).toContain('numFmtId="2"');
    expect(stylesXml).toContain("dd/mm/yyyy");

    // 4. Números negativos y decimales escritos como valores numéricos nativos sin corromper
    expect(sheet1Xml).toContain("<v>-1250.5</v>");
    expect(sheet1Xml).toContain("<v>-0.035</v>");
    expect(sheet1Xml).toContain("<v>0.1234</v>");
    expect(sheet1Xml).toContain("<v>42</v>");
    expect(sheet1Xml).toContain("<v>3.75</v>");
    expect(sheet1Xml).toContain("<v>12.3456</v>");
    expect(sheet1Xml).toContain("<v>2500</v>");

    // 5. Fecha ISO convertida a número serial Excel para 2026-06-15 (46188)
    expect(sheet1Xml).toContain("<v>46188</v>");

    // 6. Celdas de texto con fórmulas neutralizadas con comilla simple
    const allTextXml = `${sharedStringsXml}\n${sheet1Xml}\n${sheet2Xml}`;
    expect(allTextXml).toContain("'=");
    expect(allTextXml).toContain("'+1+1");
    expect(allTextXml).toContain("Sí");
    expect(allTextXml).toContain("No");
    expect(allTextXml).toContain("Total normal");
  });

  it("acepta pestañas vacías (solo cabecera) sin fallar", async () => {
    const generator = new WriteExcelSpreadsheetGenerator();

    const bytes = await generator.generate({
      sheets: [
        {
          name: "Vacía",
          columns: [
            { header: "Col A", width: 15 },
            { header: "Col B", width: 15 },
          ],
          rows: [],
        },
      ],
    });

    expect(hasValidZipSignature(bytes)).toBe(true);
    const entries = extractXlsxXmlEntries(bytes);
    expect(entries.get("xl/workbook.xml")).toContain('name="Vacía"');
  });
});
