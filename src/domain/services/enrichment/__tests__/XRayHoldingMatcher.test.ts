import { describe, expect, it } from "vitest";
import {
  normalizeHoldingNameKey,
  normalizeHoldingSymbol,
  XRayHoldingMatcher,
} from "@/domain/services/enrichment/XRayHoldingMatcher";

describe("XRayHoldingMatcher", () => {
  it("normaliza símbolos en mayúsculas y nombres depurando diacríticos, sufijos societarios y clases", () => {
    expect(normalizeHoldingSymbol(" aapl ")).toBe("AAPL");
    expect(normalizeHoldingSymbol("   ")).toBeNull();
    expect(normalizeHoldingSymbol(null)).toBeNull();

    expect(normalizeHoldingNameKey("Apple Inc.")).toBe("apple");
    expect(normalizeHoldingNameKey("Alphabet Inc. Class A")).toBe("alphabet");
    expect(normalizeHoldingNameKey("Telefónica, S.A.")).toBe("telefonica");
    expect(normalizeHoldingNameKey("ASML Holding N.V.")).toBe("asml holding");
    expect(normalizeHoldingNameKey("Novo Nordisk A/S")).toBe("novo nordisk");
  });

  it("resuelve clave primaria por ticker cuando existe símbolo explícito", () => {
    const index = XRayHoldingMatcher.buildIndex([
      { symbol: "AAPL", name: "Apple Inc." },
    ]);

    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: " aapl ", name: "Cualquier Nombre" },
        index,
      ),
    ).toBe("AAPL");
  });

  it("resuelve secundariamente por nombre normalizado de forma unívoca cuando falta ticker (Escenario 8)", () => {
    const index = XRayHoldingMatcher.buildIndex([
      { symbol: "AAPL", name: "Apple Inc." },
      { symbol: "MSFT", name: "Microsoft Corp." },
      { symbol: null, name: "Apple" },
    ]);

    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Apple" },
        index,
      ),
    ).toBe("AAPL");

    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Microsoft" },
        index,
      ),
    ).toBe("MSFT");
  });

  it("evita falsos positivos cuando dos tickers distintos comparten el mismo nombre normalizado", () => {
    const index = XRayHoldingMatcher.buildIndex([
      { symbol: "GOOG", name: "Alphabet Inc. Class C" },
      { symbol: "GOOGL", name: "Alphabet Inc. Class A" },
      { symbol: "AAPL", name: "Apple Inc." },
    ]);

    // Ambiguo: GOOG y GOOGL normalizan ambos a "alphabet" => sin ticker NO hereda ninguno
    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Alphabet Inc." },
        index,
      ),
    ).toBe("alphabet");

    // Los que sí tienen ticker conservan su clave primaria exacta
    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: "GOOG", name: "Alphabet Inc. Class C" },
        index,
      ),
    ).toBe("GOOG");
    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: "GOOGL", name: "Alphabet Inc. Class A" },
        index,
      ),
    ).toBe("GOOGL");

    // Unívoco en el mismo índice sigue resolviendo
    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Apple" },
        index,
      ),
    ).toBe("AAPL");
  });

  it("usa nameKey cuando ninguna posición del universo aporta ticker para ese nombre", () => {
    const index = XRayHoldingMatcher.buildIndex([
      { symbol: null, name: "Novo Nordisk A/S" },
      { symbol: null, name: "Novo Nordisk" },
    ]);

    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Novo Nordisk A/S" },
        index,
      ),
    ).toBe("novo nordisk");
    expect(
      XRayHoldingMatcher.resolveCanonicalKey(
        { symbol: null, name: "Novo Nordisk" },
        index,
      ),
    ).toBe("novo nordisk");
  });

  it("detecta claves canónicas duplicadas incluyendo colisiones ticker vs nombre unívoco", () => {
    const duplicates = XRayHoldingMatcher.findDuplicateCanonicalKeys([
      { symbol: "AAPL", name: "Apple Inc." },
      { symbol: null, name: "Apple" },
      { symbol: "MSFT", name: "Microsoft Corp." },
    ]);

    expect(duplicates).toEqual(["AAPL"]);
    expect(
      XRayHoldingMatcher.findDuplicateCanonicalKeys([
        { symbol: "AAPL", name: "Apple Inc." },
        { symbol: "MSFT", name: "Microsoft Corp." },
      ]),
    ).toEqual([]);
  });
});
