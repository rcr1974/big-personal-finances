import { describe, expect, it } from "vitest";
import { createWatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import { createWatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import {
  createWatchlistInstrument,
  updateWatchlistInstrument,
} from "@/domain/entities/WatchlistInstrument";
import {
  buildWatchlistLinks,
  createWatchlistLink,
  validateSafeHttpsUrl,
} from "@/domain/entities/WatchlistLink";
import {
  createWatchlistTag,
  deduplicateWatchlistTags,
  normalizeWatchlistTag,
} from "@/domain/entities/WatchlistTag";
import { ValidationError } from "@/domain/errors/DomainError";

const NOW_ISO = "2026-03-01T10:00:00.000Z";
const LATER_ISO = "2026-03-05T12:00:00.000Z";

describe("Entidades de Dominio de Watchlist (Spec 14 — S32)", () => {
  it("WatchlistInstrument normaliza identificadores en mayúsculas, valida terBps entero y bloquea autorreferencia de benchmark", () => {
    const inst = createWatchlistInstrument({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "user-1",
      name: "  Vanguard Global Stock Index  ",
      isin: "  ie00b03hd191  ",
      ticker: "  iwda ",
      yahooTicker: "  iwda.as ",
      morningstarId: "  f00000xxxx ",
      type: "fund",
      assetManager: "  Vanguard  ",
      terBps: 18,
      benchmarkInstrumentId: "22222222-2222-4222-8222-222222222222",
      benchmarkLabel: "  MSCI World EUR  ",
      linkedVehicleId: "33333333-3333-4333-8333-333333333333",
      description: "  Fondo indexado global  ",
      notes: "  Revisar TER anualmente  ",
      nowIso: NOW_ISO,
    });

    expect(inst).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "user-1",
      name: "Vanguard Global Stock Index",
      isin: "IE00B03HD191",
      ticker: "IWDA",
      yahooTicker: "IWDA.AS",
      morningstarId: "F00000XXXX",
      type: "fund",
      assetManager: "Vanguard",
      category: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      terBps: 18,
      benchmarkInstrumentId: "22222222-2222-4222-8222-222222222222",
      benchmarkLabel: "MSCI World EUR",
      linkedVehicleId: "33333333-3333-4333-8333-333333333333",
      benchmarkKey: null,
      isBenchmark: false,
      description: "Fondo indexado global",
      notes: "Revisar TER anualmente",
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });

    // Autorreferencia -> ValidationError
    expect(() =>
      createWatchlistInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "Ticker inválido",
        type: "etf",
        yahooTicker: "VWCE?x=1",
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    const updatedYahoo = updateWatchlistInstrument(
      inst,
      { yahooTicker: "  vwce.de " },
      LATER_ISO,
    );
    expect(updatedYahoo.yahooTicker).toBe("VWCE.DE");

    expect(() =>
      createWatchlistInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "Auto Benchmark",
        type: "index",
        benchmarkInstrumentId: "11111111-1111-4111-8111-111111111111",
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // terBps no entero o fuera de rango
    expect(() =>
      createWatchlistInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "TER decimal",
        type: "fund",
        terBps: 12.5,
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createWatchlistInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "TER negativo",
        type: "fund",
        terBps: -1,
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createWatchlistInstrument({
        id: "11111111-1111-4111-8111-111111111111",
        userId: "user-1",
        name: "TER excesivo",
        type: "fund",
        terBps: 10001,
        nowIso: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // Update parcial, rechazo de vacío sin allowNoScalarChanges y rechazo de autorreferencia
    expect(() => updateWatchlistInstrument(inst, {}, LATER_ISO)).toThrow(
      ValidationError,
    );

    const touchedOnly = updateWatchlistInstrument(inst, {}, LATER_ISO, {
      allowNoScalarChanges: true,
    });
    expect(touchedOnly.updatedAt).toBe(LATER_ISO);
    expect(touchedOnly.name).toBe(inst.name);

    expect(() =>
      updateWatchlistInstrument(
        inst,
        { benchmarkInstrumentId: inst.id },
        LATER_ISO,
      ),
    ).toThrow(ValidationError);

    const updated = updateWatchlistInstrument(
      inst,
      { terBps: 12, isin: "  lu0996182563 ", notes: "" },
      LATER_ISO,
    );
    expect(updated.terBps).toBe(12);
    expect(updated.isin).toBe("LU0996182563");
    expect(updated.notes).toBeNull();
    expect(updated.updatedAt).toBe(LATER_ISO);
  });

  it("WatchlistLink exige https:// seguro sin credenciales y respeta el tope de 10 enlaces con sortOrder determinista", () => {
    expect(
      validateSafeHttpsUrl("  https://www.morningstar.es/es/funds/snapshot  "),
    ).toBe("https://www.morningstar.es/es/funds/snapshot");

    for (const bad of [
      "http://example.com",
      "javascript:alert(1)",
      "data:text/html,hola",
      "https://user:pass@example.com",
      "https://example.com/con espacios",
      `https://example.com/${"x".repeat(500)}`,
    ]) {
      expect(() => validateSafeHttpsUrl(bad)).toThrow(ValidationError);
    }

    const single = createWatchlistLink({
      id: "link-1",
      userId: "user-1",
      instrumentId: "inst-1",
      provider: "morningstar",
      label: "  Ficha Morningstar  ",
      url: "https://www.morningstar.es/es/",
      sortOrder: 0,
      createdAt: NOW_ISO,
    });
    expect(single.label).toBe("Ficha Morningstar");
    expect(single.sortOrder).toBe(0);

    let seq = 0;
    const links = buildWatchlistLinks({
      userId: "user-1",
      instrumentId: "inst-1",
      links: [
        { provider: "morningstar", label: "Uno", url: "https://a.example.com" },
        { provider: "justetf", label: "Dos", url: "https://b.example.com" },
      ],
      createdAt: NOW_ISO,
      generateId: () => `link-${++seq}`,
    });
    expect(links.map((l) => [l.id, l.sortOrder])).toEqual([
      ["link-1", 0],
      ["link-2", 1],
    ]);

    expect(() =>
      buildWatchlistLinks({
        userId: "user-1",
        instrumentId: "inst-1",
        links: Array.from({ length: 11 }, (_, i) => ({
          provider: "other" as const,
          label: `L${i}`,
          url: `https://example.com/${i}`,
        })),
        createdAt: NOW_ISO,
        generateId: () => "id",
      }),
    ).toThrow(ValidationError);
  });

  it("WatchlistTag normaliza con es-ES, deduplica determinísticamente y exige máximo 15 etiquetas", () => {
    expect(normalizeWatchlistTag("  Ásia   Pacífico  ")).toEqual({
      tag: "Ásia Pacífico",
      normalizedTag: "ásia pacífico",
    });

    const single = createWatchlistTag({
      id: "tag-1",
      userId: "user-1",
      instrumentId: "inst-1",
      tag: "  Renta  Variable ",
      createdAt: NOW_ISO,
    });
    expect(single.tag).toBe("Renta Variable");
    expect(single.normalizedTag).toBe("renta variable");

    let seq = 0;
    const deduped = deduplicateWatchlistTags({
      userId: "user-1",
      instrumentId: "inst-1",
      tags: ["Indexado", "  indexado ", "Calidad  Global", "CALIDAD GLOBAL", "RV"],
      createdAt: NOW_ISO,
      generateId: () => `tag-${++seq}`,
    });
    expect(deduped.map((t) => [t.tag, t.normalizedTag])).toEqual([
      ["Indexado", "indexado"],
      ["Calidad Global", "calidad global"],
      ["RV", "rv"],
    ]);

    expect(() =>
      deduplicateWatchlistTags({
        userId: "user-1",
        instrumentId: "inst-1",
        tags: Array.from({ length: 16 }, (_, i) => `Tag ${i + 1}`),
        createdAt: NOW_ISO,
        generateId: () => "id",
      }),
    ).toThrow(ValidationError);
  });

  it("WatchlistAnnualReturn valida año, returnBps entero y source", () => {
    const entry = createWatchlistAnnualReturn({
      id: "ret-1",
      userId: "user-1",
      instrumentId: "inst-1",
      year: 2025,
      returnBps: 677,
      source: "system_seed",
      updatedAt: NOW_ISO,
    });
    expect(entry.returnBps).toBe(677);

    expect(() =>
      createWatchlistAnnualReturn({
        id: "ret-2",
        userId: "user-1",
        instrumentId: "inst-1",
        year: 1899,
        returnBps: 100,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createWatchlistAnnualReturn({
        id: "ret-3",
        userId: "user-1",
        instrumentId: "inst-1",
        year: 2025,
        returnBps: 12.34,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });

  it("WatchlistMonthlyReturn valida closePrice/returnBps (al menos uno no nulo), rango de año y normaliza -0 (Spec 15 — S35)", () => {
    const both = createWatchlistMonthlyReturn({
      id: "mret-1",
      userId: "user-1",
      instrumentId: "inst-1",
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: -0,
      source: "csv",
      updatedAt: NOW_ISO,
    });
    expect(both).toEqual({
      id: "mret-1",
      userId: "user-1",
      instrumentId: "inst-1",
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: 0,
      source: "csv",
      updatedAt: NOW_ISO,
    });
    expect(Object.is(both.returnBps, -0)).toBe(false);

    const priceOnly = createWatchlistMonthlyReturn({
      id: "mret-2",
      userId: "user-1",
      instrumentId: "inst-1",
      yearMonth: "2026-11",
      closePrice: "108.423456",
      returnBps: null,
      source: "manual",
      updatedAt: NOW_ISO,
    });
    expect(priceOnly.closePrice).toBe("108.423456");
    expect(priceOnly.returnBps).toBeNull();

    const returnOnly = createWatchlistMonthlyReturn({
      id: "mret-3",
      userId: "user-1",
      instrumentId: "inst-1",
      yearMonth: "2026-10",
      closePrice: null,
      returnBps: -298,
      source: "manual",
      updatedAt: NOW_ISO,
    });
    expect(returnOnly.closePrice).toBeNull();
    expect(returnOnly.returnBps).toBe(-298);

    // Ambos nulos -> ValidationError
    expect(() =>
      createWatchlistMonthlyReturn({
        id: "mret-4",
        userId: "user-1",
        instrumentId: "inst-1",
        yearMonth: "2026-09",
        closePrice: null,
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // Precio <= 0 o > 6 decimales -> ValidationError
    expect(() =>
      createWatchlistMonthlyReturn({
        id: "mret-5",
        userId: "user-1",
        instrumentId: "inst-1",
        yearMonth: "2026-09",
        closePrice: "0.00",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
    expect(() =>
      createWatchlistMonthlyReturn({
        id: "mret-6",
        userId: "user-1",
        instrumentId: "inst-1",
        yearMonth: "2026-09",
        closePrice: "10.1234567",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    // Año fuera de 1900..2100 o returnBps fuera de rango
    expect(() =>
      createWatchlistMonthlyReturn({
        id: "mret-7",
        userId: "user-1",
        instrumentId: "inst-1",
        yearMonth: "1899-12",
        closePrice: "100",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
    expect(() =>
      createWatchlistMonthlyReturn({
        id: "mret-8",
        userId: "user-1",
        instrumentId: "inst-1",
        yearMonth: "2025-12",
        closePrice: null,
        returnBps: -10001,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });
});
