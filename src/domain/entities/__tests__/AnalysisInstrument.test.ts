import { describe, expect, it } from "vitest";
import {
  createAnalysisInstrument,
  updateAnalysisInstrument,
} from "@/domain/entities/AnalysisInstrument";
import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { ValidationError } from "@/domain/errors/DomainError";

const NOW_ISO = "2026-03-01T10:00:00.000Z";
const LATER_ISO = "2026-03-05T12:00:00.000Z";

describe("Entidad AnalysisInstrument", () => {
  it("crea un instrumento válido normalizando espacios y conservando mayúsculas/minúsculas en isinOrTicker", () => {
    const instrument = createAnalysisInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "user-1",
      name: "  Vanguard Global Stock Index  ",
      isinOrTicker: "  IE00B03HCZ61 · Acc EUR  ",
      yahooTicker: "  0p00000rqc.f  ",
      type: "fund",
      linkedVehicleId: "22222222-2222-4222-8222-222222222222",
      notes: "  Fondo indexado global  ",
      nowIso: NOW_ISO,
    });

    expect(instrument).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "user-1",
      name: "Vanguard Global Stock Index",
      isinOrTicker: "IE00B03HCZ61 · Acc EUR",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: "22222222-2222-4222-8222-222222222222",
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Fondo indexado global",
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
  });

  it("rechaza nombre vacío o demasiado largo y longitudes fuera de límite", () => {
    expect(() =>
      createAnalysisInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "   ",
        type: "etf",
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAnalysisInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "A".repeat(121),
        type: "etf",
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAnalysisInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "ETF Válido",
        isinOrTicker: "X".repeat(41),
        type: "etf",
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAnalysisInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "ETF Válido",
        type: "etf",
        notes: "N".repeat(501),
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("actualiza campos preservando benchmarkKey/isBenchmark y rechaza actualización vacía", () => {
    const benchmark = createAnalysisInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "user-1",
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI · Índice neto EUR",
      type: "index",
      benchmarkKey: "msci_world_eur",
      isBenchmark: true,
      nowIso: NOW_ISO,
    });

    expect(() => updateAnalysisInstrument(benchmark, {}, LATER_ISO)).toThrow(
      ValidationError,
    );

    const updated = updateAnalysisInstrument(
      benchmark,
      {
        notes: "  Referencia principal  ",
        linkedVehicleId: "33333333-3333-4333-8333-333333333333",
      },
      LATER_ISO,
    );

    expect(updated.notes).toBe("Referencia principal");
    expect(updated.yahooTicker).toBeNull();

    const updatedTicker = updateAnalysisInstrument(
      updated,
      { yahooTicker: "  ^gspc " },
      LATER_ISO,
    );
    expect(updatedTicker.yahooTicker).toBe("^GSPC");

    expect(() =>
      updateAnalysisInstrument(
        updatedTicker,
        { yahooTicker: "BAD/TICKER" },
        LATER_ISO,
      ),
    ).toThrow(ValidationError);
    expect(updated.linkedVehicleId).toBe(
      "33333333-3333-4333-8333-333333333333",
    );
    expect(updated.isBenchmark).toBe(true);
    expect(updated.benchmarkKey).toBe("msci_world_eur");
    expect(updated.createdAt).toBe(NOW_ISO);
    expect(updated.updatedAt).toBe(LATER_ISO);
  });
});

describe("Entidad InstrumentAnnualReturn", () => {
  it("crea una rentabilidad anual válida en puntos básicos enteros", () => {
    const entry = createInstrumentAnnualReturn({
      id: "44444444-4444-4444-8444-444444444444",
      userId: "user-1",
      instrumentId: "11111111-1111-4111-8111-111111111111",
      year: 2025,
      returnBps: 677,
      source: "manual",
      updatedAt: NOW_ISO,
    });

    expect(entry).toEqual({
      id: "44444444-4444-4444-8444-444444444444",
      userId: "user-1",
      instrumentId: "11111111-1111-4111-8111-111111111111",
      year: 2025,
      returnBps: 677,
      source: "manual",
      updatedAt: NOW_ISO,
    });
  });

  it("rechaza años, returnBps no enteros o fuera de rango", () => {
    expect(() =>
      createInstrumentAnnualReturn({
        id: "44444444-4444-4444-8444-444444444444",
        userId: "user-1",
        instrumentId: "11111111-1111-4111-8111-111111111111",
        year: 1899,
        returnBps: 100,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentAnnualReturn({
        id: "44444444-4444-4444-8444-444444444444",
        userId: "user-1",
        instrumentId: "11111111-1111-4111-8111-111111111111",
        year: 2025,
        returnBps: -10001,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentAnnualReturn({
        id: "44444444-4444-4444-8444-444444444444",
        userId: "user-1",
        instrumentId: "11111111-1111-4111-8111-111111111111",
        year: 2025,
        returnBps: 12.5,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });
});
