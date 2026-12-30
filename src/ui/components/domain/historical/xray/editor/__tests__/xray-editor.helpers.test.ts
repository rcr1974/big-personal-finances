import { describe, expect, it } from "vitest";
import type { PreviewYahooXRayResponseDto } from "@/shared/contracts/xray.contract";
import {
  buildInitialEditorDraft,
  mergePastedHoldingsIntoDraft,
  mergeYahooPreviewIntoDraft,
} from "@/ui/components/domain/historical/xray/editor/xray-editor.helpers";
import type { DraftHoldingRow } from "@/ui/components/domain/historical/xray/editor/xray-editor.types";
import { validateAndBuildSavePayload } from "@/ui/components/domain/historical/xray/editor/xray-editor-validation.helpers";

function createRow(overrides: Partial<DraftHoldingRow>): DraftHoldingRow {
  return {
    localId: "row-1",
    name: "Apple Inc.",
    symbol: "AAPL",
    weightText: "4,12",
    source: "yahoo",
    yahooWeightBps: 412,
    originalYahooName: "Apple Inc.",
    originalYahooSymbol: "AAPL",
    ...overrides,
  };
}

describe("xray-editor.helpers (matching canónico compartido con dominio)", () => {
  it("fusiona desde Yahoo sobre una fila manual sin ticker ('Apple' <-> 'AAPL') sin duplicar", () => {
    const draft = buildInitialEditorDraft(null);
    const manualDraft = {
      ...draft,
      rows: [
        createRow({
          localId: "manual-apple",
          name: "Apple",
          symbol: "",
          weightText: "5,00",
          source: "manual",
          yahooWeightBps: null,
          originalYahooName: null,
          originalYahooSymbol: null,
        }),
      ],
    };

    const preview: PreviewYahooXRayResponseDto = {
      yahooTicker: "VWCE.DE",
      shortName: "Vanguard FTSE All-World",
      coverageStatus: "full",
      assetAllocation: { stockBps: 9900, bondBps: 0, cashBps: 100, otherBps: 0 },
      valuation: {
        peHundredths: 2000,
        pbHundredths: 300,
        peCategoryHundredths: null,
        pbCategoryHundredths: null,
      },
      topHoldings: [
        {
          symbol: "AAPL",
          name: "Apple Inc.",
          weightBps: 412,
          source: "yahoo",
          yahooWeightBps: null,
        },
        {
          symbol: "MSFT",
          name: "Microsoft Corp.",
          weightBps: 380,
          source: "yahoo",
          yahooWeightBps: null,
        },
      ],
      sectorWeights: [{ sector: "technology", weightBps: 2500 }],
      fetchedAt: "2026-12-30T10:00:00.000Z",
    };

    const merged = mergeYahooPreviewIntoDraft(manualDraft, preview);

    expect(merged.rows).toHaveLength(2);
    const appleRow = merged.rows.find((row) => row.name === "Apple");
    expect(appleRow).toMatchObject({
      weightText: "5,00",
      source: "manual_override",
      yahooWeightBps: 412,
      originalYahooName: "Apple Inc.",
      originalYahooSymbol: "AAPL",
    });

    const validation = validateAndBuildSavePayload(merged);
    expect(validation.ok).toBe(true);
  });

  it("actualiza fila AAPL existente al pegar formato 2 columnas sin ticker ('Apple; 5,00%')", () => {
    const currentRows: DraftHoldingRow[] = [
      createRow({
        localId: "yahoo-aapl",
        name: "Apple Inc.",
        symbol: "AAPL",
        weightText: "4,12",
        source: "yahoo",
        yahooWeightBps: 412,
      }),
    ];

    const merged = mergePastedHoldingsIntoDraft(currentRows, [
      { symbol: null, name: "Apple", weightBps: 500, lineNumber: 1 },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      symbol: "AAPL",
      weightText: "5,00",
      source: "manual_override",
      yahooWeightBps: 412,
    });
  });

  it("unifica sufijos societarios con barra/punto ('Novo Nordisk A/S' <-> 'Novo Nordisk') en pegado rápido", () => {
    const currentRows: DraftHoldingRow[] = [
      createRow({
        localId: "manual-novo",
        name: "Novo Nordisk A/S",
        symbol: "",
        weightText: "1,00",
        source: "manual",
        yahooWeightBps: null,
        originalYahooName: null,
        originalYahooSymbol: null,
      }),
    ];

    const merged = mergePastedHoldingsIntoDraft(currentRows, [
      { symbol: null, name: "Novo Nordisk", weightBps: 108, lineNumber: 1 },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.weightText).toBe("1,08");
  });

  it("detecta duplicados en validación del editor para colisiones ticker vs nombre unívoco y sufijos A/S", () => {
    const draft = buildInitialEditorDraft(null);
    const duplicateDraft = {
      ...draft,
      rows: [
        createRow({
          localId: "r1",
          name: "Apple Inc.",
          symbol: "AAPL",
          weightText: "4,00",
          source: "manual",
          yahooWeightBps: null,
        }),
        createRow({
          localId: "r2",
          name: "Apple",
          symbol: "",
          weightText: "5,00",
          source: "manual",
          yahooWeightBps: null,
        }),
        createRow({
          localId: "r3",
          name: "Novo Nordisk A/S",
          symbol: "",
          weightText: "1,00",
          source: "manual",
          yahooWeightBps: null,
        }),
        createRow({
          localId: "r4",
          name: "Novo Nordisk",
          symbol: "",
          weightText: "2,00",
          source: "manual",
          yahooWeightBps: null,
        }),
      ],
    };

    const result = validateAndBuildSavePayload(duplicateDraft);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.rowErrors["r2"]).toMatch(/duplicada/i);
      expect(result.rowErrors["r4"]).toMatch(/duplicada/i);
    }
  });
});
