import { describe, expect, it } from "vitest";
import { InstrumentCsvParser } from "@/domain/services/InstrumentCsvParser";

describe("InstrumentCsvParser (RFC-4180 puro, cero parseFloat)", () => {
  it("autodetecta y parsea el CSV real de Investing.com en español con BOM UTF-8, comillas y orden descendente", () => {
    const csv = [
      '\uFEFF"Fecha","Último","Apertura","Máximo","Mínimo","% var."',
      '"Dic 2026","217,572","224,100","225,000","216,200","-2,98%"',
      '"Nov 2026","224,255","220,000","226,400","219,500","+1,93%"',
      '"Oct 2026","220,000","218,000","221,000","217,000","0,92%"',
      '"Sep 2026","1.217,572","1.200,000","1.220,000","1.195,000","-0,31%"',
    ].join("\r\n");

    const result = InstrumentCsvParser.parse(csv, "auto");

    expect(result.detectedFormat).toBe("investing_monthly");
    expect(result.detectedGranularity).toBe("monthly");
    expect(result.totalDataRows).toBe(4);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        period: "2026-12",
        closePrice: "217.572",
        returnBps: -298,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 3,
        period: "2026-11",
        closePrice: "224.255",
        returnBps: 193,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 4,
        period: "2026-10",
        closePrice: "220.000",
        returnBps: 92,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 5,
        period: "2026-09",
        closePrice: "1217.572",
        returnBps: -31,
        kind: "valid",
        errorMessage: null,
      },
    ]);
  });

  it("autodetecta Investing.com en inglés con separador coma y meses abreviados EN", () => {
    const csv = [
      'Date,"Price","Open","High","Low","Vol.","Change %"',
      '"Dec 2025","1,217.572","1,200.000","1,230.000","1,190.000","12.3K","+1.46%"',
      '"Jan 2025","1,100.00","1,050.00","1,110.00","1,040.00","-","-2.10%"',
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "auto");

    expect(result.detectedFormat).toBe("investing_monthly");
    expect(result.detectedGranularity).toBe("monthly");
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        period: "2025-12",
        closePrice: "1217.572",
        returnBps: 146,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 3,
        period: "2025-01",
        closePrice: "1100.00",
        returnBps: -210,
        kind: "valid",
        errorMessage: null,
      },
    ]);
  });

  it("soporta CSV mensual genérico con separador ';' y formatos de fecha YYYY-MM, MM/YYYY, DD.MM.YYYY, DD/MM/YYYY y YYYY-MM-DD", () => {
    const csv = [
      "Fecha;Precio;% var.",
      "2025-01;100,50;+2,15%",
      "02/2025;103,00;",
      "31.03.2025;;-1,25%",
      "30/04/2025;101,71;N/D",
      "2025-05-31;104,00;+2,25%",
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "auto");

    expect(result.detectedFormat).toBe("generic_monthly");
    expect(result.detectedGranularity).toBe("monthly");
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        period: "2025-01",
        closePrice: "100.50",
        returnBps: 215,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 3,
        period: "2025-02",
        closePrice: "103.00",
        returnBps: null,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 4,
        period: "2025-03",
        closePrice: null,
        returnBps: -125,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 5,
        period: "2025-04",
        closePrice: "101.71",
        returnBps: null,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 6,
        period: "2025-05",
        closePrice: "104.00",
        returnBps: 225,
        kind: "valid",
        errorMessage: null,
      },
    ]);
  });

  it("clasifica filas con fecha válida pero Último y % var. vacíos, '-' o 'N/D' como ignored_empty sin bloquear", () => {
    const csv = [
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
      '"Dic 2026","217,572","224,100","225,000","216,200","-2,98%"',
      '"Nov 2026","-","","","","N/D"',
      '"Oct 2026","","","","",""',
      '"Sep 2026","210,000","208,000","212,000","207,000",""',
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "auto");

    expect(result.detectedFormat).toBe("investing_monthly");
    expect(result.errors).toEqual([]);
    expect(result.totalDataRows).toBe(4);
    expect(result.rows.map((r) => ({ line: r.lineNumber, period: r.period, kind: r.kind }))).toEqual([
      { line: 2, period: "2026-12", kind: "valid" },
      { line: 3, period: "2026-11", kind: "ignored_empty" },
      { line: 4, period: "2026-10", kind: "ignored_empty" },
      { line: 5, period: "2026-09", kind: "valid" },
    ]);
  });

  it("autodetecta y parsea CSV anual con filas N/D ignoradas", () => {
    const csv = [
      "Año;Rentabilidad",
      "2025;+6,77%",
      "2024;+26,60%",
      "2023;N/D",
      "2022;-12,78%",
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "auto");

    expect(result.detectedFormat).toBe("annual");
    expect(result.detectedGranularity).toBe("annual");
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        period: "2025",
        closePrice: null,
        returnBps: 677,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 3,
        period: "2024",
        closePrice: null,
        returnBps: 2660,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 4,
        period: "2023",
        closePrice: null,
        returnBps: null,
        kind: "ignored_empty",
        errorMessage: null,
      },
      {
        lineNumber: 5,
        period: "2022",
        closePrice: null,
        returnBps: -1278,
        kind: "valid",
        errorMessage: null,
      },
    ]);
  });

  it("reporta errores bloqueantes con nº de línea exacto ante fechas inválidas, números malformados y periodos duplicados", () => {
    const csv = [
      'Fecha,"Último","% var."',
      '"Dic 2026","217,572","-2,98%"',
      '"FechaMala","200,00","+1,00%"',
      '"Nov 2026","abc","+1,00%"',
      '"Oct 2026","200,00","no-es-pct"',
      '"Dic 2026","218,000","+0,50%"',
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "monthly");

    expect(result.detectedGranularity).toBe("monthly");
    expect(result.rows[0]?.kind).toBe("valid");
    expect(result.rows[1]?.kind).toBe("error");
    expect(result.rows[1]?.lineNumber).toBe(3);
    expect(result.rows[2]?.kind).toBe("error");
    expect(result.rows[2]?.lineNumber).toBe(4);
    expect(result.rows[3]?.kind).toBe("error");
    expect(result.rows[3]?.lineNumber).toBe(5);
    expect(result.rows[4]?.kind).toBe("error");
    expect(result.rows[4]?.lineNumber).toBe(6);
    expect(result.rows[4]?.errorMessage).toMatch(/duplicado/i);
  });

  it("rechaza cabeceras no reconocibles, comillas sin cerrar y exceso del límite de 5.000 filas", () => {
    const badHeaders = InstrumentCsvParser.parse("ColA,ColB\n1,2", "auto");
    expect(badHeaders.detectedFormat).toBeNull();
    expect(badHeaders.detectedGranularity).toBeNull();
    expect(badHeaders.errors.length).toBeGreaterThan(0);

    const unclosedQuote = InstrumentCsvParser.parse(
      'Fecha,"Último"\n"Dic 2026,"217,572"',
      "monthly",
    );
    expect(unclosedQuote.rows[0]?.kind).toBe("error");
    expect(unclosedQuote.rows[0]?.lineNumber).toBe(2);

    const tooManyLines = ["Año,% var."];
    for (let i = 0; i < 5001; i += 1) {
      tooManyLines.push("2025,+1,00%");
    }
    const overflow = InstrumentCsvParser.parse(tooManyLines.join("\n"), "annual");
    expect(overflow.errors.some((e) => e.includes("5.000"))).toBe(true);
  });

  it("resiste entradas largas con espacios sin ReDoS en parseMonthlyPeriod", () => {
    const adversarialDate = `a${" ".repeat(50_000)}!`;
    const csv = `Fecha,Último,% var.\n"${adversarialDate}","100,00","+1,00%"`;

    const startedAt = performance.now();
    const result = InstrumentCsvParser.parse(csv, "monthly");
    const elapsedMs = performance.now() - startedAt;

    expect(elapsedMs).toBeLessThan(100);
    expect(result.rows[0]?.kind).toBe("error");
    expect(result.rows[0]?.lineNumber).toBe(2);
    expect(result.errors.length).toBeGreaterThan(0);
    expect((result.rows[0]?.errorMessage ?? "").length).toBeLessThan(200);
  });

  it("rechaza filas con columnas sobrantes no vacías (comas decimales sin comillas) y acepta decimales entrecomillados o separador ';'", () => {
    const unquotedMonthly = [
      "Fecha,Último,% var.",
      "2025-01,100,50,2,50%",
    ].join("\n");
    const monthlyRes = InstrumentCsvParser.parse(unquotedMonthly, "monthly");
    expect(monthlyRes.rows[0]?.kind).toBe("error");
    expect(monthlyRes.rows[0]?.errorMessage).toMatch(/columnas/i);
    expect(monthlyRes.errors.length).toBeGreaterThan(0);

    const unquotedAnnual = ["Año,% var.", "2025,+10,15%"].join("\n");
    const annualErrRes = InstrumentCsvParser.parse(unquotedAnnual, "annual");
    expect(annualErrRes.rows[0]?.kind).toBe("error");
    expect(annualErrRes.rows[0]?.errorMessage).toMatch(/columnas/i);

    const quotedAnnual = ['Año,% var.', '2025,"+10,15%"'].join("\n");
    const annualOkRes = InstrumentCsvParser.parse(quotedAnnual, "annual");
    expect(annualOkRes.errors).toEqual([]);
    expect(annualOkRes.rows[0]?.kind).toBe("valid");
    expect(annualOkRes.rows[0]?.returnBps).toBe(1015);

    const trailingEmptySemi = [
      "Fecha;Precio;% var.",
      "2025-01;100,50;+2,15%;",
    ].join("\n");
    const trailingOkRes = InstrumentCsvParser.parse(trailingEmptySemi, "monthly");
    expect(trailingOkRes.errors).toEqual([]);
    expect(trailingOkRes.rows[0]?.kind).toBe("valid");
    expect(trailingOkRes.rows[0]?.closePrice).toBe("100.50");
    expect(trailingOkRes.rows[0]?.returnBps).toBe(215);
  });

  it("prioriza Adj Close sobre Close en CSV de Yahoo Finance (sin parseFloat, soporta filas null como ignored_empty) (Spec 15 — S35)", () => {
    const yahooCsv = [
      "Date,Open,High,Low,Close,Adj Close,Volume",
      "2025-01-01,100.000000,105.500000,99.200000,104.500000,103.850125,1500000",
      "2025-02-01,104.500000,108.000000,103.000000,107.000000,106.950000,1200000",
      "2025-03-01,null,null,null,null,null,null",
    ].join("\n");

    const result = InstrumentCsvParser.parse(yahooCsv, "auto");

    expect(result.detectedGranularity).toBe("monthly");
    expect(result.detectedFormat).toBe("generic_monthly");
    expect(result.errors).toEqual([]);
    expect(result.totalDataRows).toBe(3);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        period: "2025-01",
        closePrice: "103.850125",
        returnBps: null,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 3,
        period: "2025-02",
        closePrice: "106.950000",
        returnBps: null,
        kind: "valid",
        errorMessage: null,
      },
      {
        lineNumber: 4,
        period: "2025-03",
        closePrice: null,
        returnBps: null,
        kind: "ignored_empty",
        errorMessage: null,
      },
    ]);
  });

  it("reconoce Adjusted Close y Cierre ajustado priorizándolos sobre Close/Cierre independientemente del orden de columnas (Spec 15 — S35)", () => {
    const adjustedFirst = [
      "Date,Adjusted Close,Close",
      "2025-04-01,98.125,99.500",
    ].join("\n");
    const resAdjustedFirst = InstrumentCsvParser.parse(adjustedFirst, "auto");
    expect(resAdjustedFirst.errors).toEqual([]);
    expect(resAdjustedFirst.detectedGranularity).toBe("monthly");
    expect(resAdjustedFirst.rows[0]?.closePrice).toBe("98.125");

    const spanishAdjustedAfter = [
      "Fecha;Cierre;Cierre ajustado",
      "2025-05;110,00;112,345",
    ].join("\n");
    const resSpanish = InstrumentCsvParser.parse(spanishAdjustedAfter, "auto");
    expect(resSpanish.errors).toEqual([]);
    expect(resSpanish.detectedGranularity).toBe("monthly");
    expect(resSpanish.rows[0]?.closePrice).toBe("112.345");

    const onlyAdjClose = ["Date,Adj Close", "2025-06-30,215.40"].join("\n");
    const resOnly = InstrumentCsvParser.parse(onlyAdjClose, "auto");
    expect(resOnly.errors).toEqual([]);
    expect(resOnly.detectedGranularity).toBe("monthly");
    expect(resOnly.rows[0]?.closePrice).toBe("215.40");
  });

  it("rechaza meses con nombres de Object.prototype (constructor, toString) como error de fila sin excepciones", () => {
    const csv = [
      "Fecha;Último;% var.",
      "constructor 2025;100,00;+1,00%",
      "toString 2025;101,00;+1,00%",
      "Ene 2025;102,00;+2,00%",
    ].join("\n");

    const result = InstrumentCsvParser.parse(csv, "monthly");
    expect(result.rows[0]?.kind).toBe("error");
    expect(result.rows[1]?.kind).toBe("error");
    expect(result.rows[2]?.kind).toBe("valid");
    expect(result.rows[2]?.period).toBe("2025-01");
  });
});
