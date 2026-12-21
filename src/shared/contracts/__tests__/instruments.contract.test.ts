import { describe, expect, it } from "vitest";
import {
  AnnualReturnOriginSchema,
  InstrumentTypeSchema,
  ReturnSourceSchema,
} from "@/shared/contracts/enums.contract";
import {
  AnalysisInstrumentDtoSchema,
  AnalysisYearSchema,
  CreateAnalysisInstrumentInputSchema,
  ListAnalysisInstrumentsResponseSchema,
  ReturnBpsSchema,
  UpdateAnalysisInstrumentInputSchema,
} from "@/shared/contracts/instruments.contract";

describe("Contratos Zod de análisis de instrumentos (S26)", () => {
  it("valida los enums cerrados de Spec 12", () => {
    expect(InstrumentTypeSchema.options).toEqual([
      "fund",
      "etf",
      "stock",
      "pension_plan",
      "index",
    ]);
    expect(ReturnSourceSchema.options).toEqual([
      "manual",
      "csv",
      "system_seed",
    ]);
    expect(AnnualReturnOriginSchema.options).toEqual([
      "explicit",
      "computed_monthly",
      "missing",
    ]);
  });

  it("valida rangos exactos de AnalysisYearSchema y ReturnBpsSchema", () => {
    expect(AnalysisYearSchema.parse(1900)).toBe(1900);
    expect(AnalysisYearSchema.parse(2025)).toBe(2025);
    expect(AnalysisYearSchema.parse(2100)).toBe(2100);
    expect(AnalysisYearSchema.safeParse(1899).success).toBe(false);
    expect(AnalysisYearSchema.safeParse(2101).success).toBe(false);
    expect(AnalysisYearSchema.safeParse(2025.5).success).toBe(false);

    expect(ReturnBpsSchema.parse(-10000)).toBe(-10000);
    expect(ReturnBpsSchema.parse(0)).toBe(0);
    expect(ReturnBpsSchema.parse(1000000)).toBe(1000000);
    expect(ReturnBpsSchema.safeParse(-10001).success).toBe(false);
    expect(ReturnBpsSchema.safeParse(1000001).success).toBe(false);
    expect(ReturnBpsSchema.safeParse(12.34).success).toBe(false);
  });

  it("normaliza CreateAnalysisInstrumentInputSchema y conserva mayúsculas/minúsculas de isinOrTicker", () => {
    const parsed = CreateAnalysisInstrumentInputSchema.parse({
      name: "  Vanguard Global Stock  ",
      isinOrTicker: "  IE00B03HCZ61 · Acc EUR  ",
      type: "fund",
      notes: "   ",
    });

    expect(parsed).toEqual({
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61 · Acc EUR",
      type: "fund",
      linkedVehicleId: null,
      notes: null,
    });

    const minimal = CreateAnalysisInstrumentInputSchema.parse({
      name: "Fondo Test",
      type: "etf",
    });
    expect(minimal.isinOrTicker).toBeNull();
    expect(minimal.linkedVehicleId).toBeNull();
    expect(minimal.notes).toBeNull();

    expect(
      CreateAnalysisInstrumentInputSchema.safeParse({
        name: "   ",
        type: "fund",
      }).success,
    ).toBe(false);
  });

  it("valida UpdateAnalysisInstrumentInputSchema rechazando payload vacío y normalizando strings vacíos a null", () => {
    expect(UpdateAnalysisInstrumentInputSchema.safeParse({}).success).toBe(
      false,
    );

    const parsed = UpdateAnalysisInstrumentInputSchema.parse({
      isinOrTicker: "   ",
      notes: "Nota actualizada",
      linkedVehicleId: null,
    });
    expect(parsed).toEqual({
      isinOrTicker: null,
      notes: "Nota actualizada",
      linkedVehicleId: null,
    });
  });

  it("valida AnalysisInstrumentDtoSchema y ListAnalysisInstrumentsResponseSchema", () => {
    const dto = AnalysisInstrumentDtoSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI · Índice neto EUR",
      type: "index",
      linkedVehicleId: null,
      linkedVehicleName: null,
      benchmarkKey: "msci_world_eur",
      isBenchmark: true,
      notes: null,
      annualYearsCount: 25,
      monthlyRecordsCount: 0,
      firstYear: 2001,
      lastYear: 2025,
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: "2026-03-01T10:00:00.000Z",
    });

    const list = ListAnalysisInstrumentsResponseSchema.parse({
      instruments: [dto],
    });
    expect(list.instruments).toHaveLength(1);
  });
});
