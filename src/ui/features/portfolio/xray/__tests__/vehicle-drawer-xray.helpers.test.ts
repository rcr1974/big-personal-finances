import { describe, expect, it } from "vitest";
import type { DraftHoldingRow } from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { buildInlineRowCandidate } from "@/ui/features/portfolio/xray/vehicle-drawer-xray.helpers";

describe("vehicle-drawer-xray.helpers", () => {
  it("rechaza duplicado inline para 'Apple' cuando ya existe AAPL y para 'Novo Nordisk' cuando ya existe 'Novo Nordisk A/S'", () => {
    const rows: DraftHoldingRow[] = [
      {
        localId: "r1",
        name: "Apple Inc.",
        symbol: "AAPL",
        weightText: "4,00",
        source: "yahoo",
        yahooWeightBps: 400,
        originalYahooName: "Apple Inc.",
        originalYahooSymbol: "AAPL",
      },
      {
        localId: "r2",
        name: "Novo Nordisk A/S",
        symbol: "",
        weightText: "1,50",
        source: "manual",
        yahooWeightBps: null,
        originalYahooName: null,
        originalYahooSymbol: null,
      },
    ];

    const dupApple = buildInlineRowCandidate(rows, {
      name: "Apple",
      symbol: "",
      weight: "2,00",
      error: null,
    });
    expect(dupApple.ok).toBe(false);

    const dupNovo = buildInlineRowCandidate(rows, {
      name: "Novo Nordisk",
      symbol: "",
      weight: "2,00",
      error: null,
    });
    expect(dupNovo.ok).toBe(false);
  });
});
