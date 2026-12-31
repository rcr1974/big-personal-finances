import { describe, expect, it } from "vitest";
import { MAX_XRAY_PASTE_LINES } from "@/shared/contracts/xray.contract";
import { parseXRayHoldingsPaste } from "@/shared/formatters/xray-holdings-paste";

describe("parseXRayHoldingsPaste", () => {
  it("parsea formato mixto de Escenario 7 (3 y 2 columnas, cabecera, línea inválida y comas decimales)", () => {
    const raw = [
      "Nombre; Peso",
      "ASML; ASML Holding N.V.; 1,15%",
      "Novo Nordisk A/S; 1,08%",
      "",
      "SinPeso",
      "aapl; Apple Inc.; 4.12%",
    ].join("\r\n");

    const result = parseXRayHoldingsPaste(raw);

    expect(result.skippedHeadersCount).toBe(1);
    expect(result.items).toEqual([
      {
        lineNumber: 2,
        symbol: "ASML",
        name: "ASML Holding N.V.",
        weightBps: 115,
      },
      {
        lineNumber: 3,
        symbol: null,
        name: "Novo Nordisk A/S",
        weightBps: 108,
      },
      {
        lineNumber: 6,
        symbol: "AAPL",
        name: "Apple Inc.",
        weightBps: 412,
      },
    ]);
    expect(result.totalWeightBps).toBe(635);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      lineNumber: 5,
      rawLine: "SinPeso",
    });
  });

  it("soporta delimitadores tabulador, pipe, coma CSV (con comillas y decimales europeos) y espacios", () => {
    const raw = [
      "Ticker\tNombre\tPeso %",
      "MSFT\tMicrosoft Corp.\t3,78%",
      "NVDA | NVIDIA Corp. | 3.45%",
      '"AAPL","Apple, Inc.","4,12%"',
      "AMZN, Amazon.com Inc., 2.95%",
      "Meta Platforms Inc., 2,10%",
      "Alphabet Inc.   1,90%",
      "Tesla Inc. 1,50%",
      "-; Telefónica, S.A.; 0,85%",
    ].join("\n");

    const result = parseXRayHoldingsPaste(raw);

    expect(result.skippedHeadersCount).toBe(1);
    expect(result.errors).toEqual([]);
    expect(result.items).toEqual([
      { lineNumber: 2, symbol: "MSFT", name: "Microsoft Corp.", weightBps: 378 },
      { lineNumber: 3, symbol: "NVDA", name: "NVIDIA Corp.", weightBps: 345 },
      { lineNumber: 4, symbol: "AAPL", name: "Apple, Inc.", weightBps: 412 },
      { lineNumber: 5, symbol: "AMZN", name: "Amazon.com Inc.", weightBps: 295 },
      {
        lineNumber: 6,
        symbol: null,
        name: "Meta Platforms Inc.",
        weightBps: 210,
      },
      { lineNumber: 7, symbol: null, name: "Alphabet Inc.", weightBps: 190 },
      { lineNumber: 8, symbol: null, name: "Tesla Inc.", weightBps: 150 },
      { lineNumber: 9, symbol: null, name: "Telefónica, S.A.", weightBps: 85 },
    ]);
    expect(result.totalWeightBps).toBe(2065);
  });

  it("ignora cabeceras estándar en español e inglés y texto vacío", () => {
    expect(parseXRayHoldingsPaste("   \n\n  ")).toEqual({
      items: [],
      errors: [],
      totalWeightBps: 0,
      skippedHeadersCount: 0,
    });

    const headersOnly = [
      "Posición; Peso%",
      "Ticker; Nombre; Peso",
      "Holding, Weight %",
      "Symbol | Name | Weight",
    ].join("\n");

    const result = parseXRayHoldingsPaste(headersOnly);
    expect(result.items).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.skippedHeadersCount).toBe(4);
  });

  it("aplica aritmética entera bps con redondeo exacto y valida rangos 1..10000, nombres y tickers", () => {
    const longName = "A".repeat(121);
    const longTicker = "T".repeat(25);
    const raw = [
      "ASML.AS; ASML Holding; 4,125%",
      "NOVO-B.CO; Novo Nordisk; 0,005%",
      "ALLIN; Acción Única; 100%",
      "ZERO; Peso Cero; 0%",
      "TINY; Peso Redondeado Cero; 0,004%",
      "NEG; Peso Negativo; -1,25%",
      "OVER; Peso Excesivo; 100,01%",
      `BIGNAME; ${longName}; 1,00%`,
      `${longTicker}; Ticker Largo; 1,00%`,
      "BAD TICKER; Ticker Con Espacio; 1,00%",
      "AAPL; ; 1,00%",
    ].join("\n");

    const result = parseXRayHoldingsPaste(raw);

    expect(result.items).toEqual([
      { lineNumber: 1, symbol: "ASML.AS", name: "ASML Holding", weightBps: 413 },
      {
        lineNumber: 2,
        symbol: "NOVO-B.CO",
        name: "Novo Nordisk",
        weightBps: 1,
      },
      {
        lineNumber: 3,
        symbol: "ALLIN",
        name: "Acción Única",
        weightBps: 10000,
      },
    ]);
    expect(result.totalWeightBps).toBe(10414);
    expect(result.errors.map((e) => e.lineNumber)).toEqual([
      4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  });

  it("respeta el límite máximo MAX_XRAY_PASTE_LINES informando error si se supera", () => {
    const lines = Array.from(
      { length: MAX_XRAY_PASTE_LINES + 5 },
      (_, idx) => `Empresa ${idx + 1}; 0,50%`,
    ).join("\n");

    const result = parseXRayHoldingsPaste(lines);

    expect(result.items).toHaveLength(MAX_XRAY_PASTE_LINES);
    expect(result.totalWeightBps).toBe(MAX_XRAY_PASTE_LINES * 50);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.lineNumber).toBe(MAX_XRAY_PASTE_LINES + 1);
  });

  it("resiste líneas largas con espacios simples sin ReDoS (tiempo lineal O(N))", () => {
    const adversarialLine = `${"a ".repeat(20_000)}sinpeso`;
    const startedAt = performance.now();
    const result = parseXRayHoldingsPaste(adversarialLine);
    const elapsedMs = performance.now() - startedAt;

    expect(elapsedMs).toBeLessThan(50);
    expect(result.items).toEqual([]);
    expect(result.errors).toHaveLength(1);
  });
});
