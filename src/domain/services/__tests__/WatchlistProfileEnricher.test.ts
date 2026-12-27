import { describe, expect, it } from "vitest";
import { WatchlistProfileEnricher } from "@/domain/services/WatchlistProfileEnricher";
import type { MarketInstrumentProfileData } from "@/domain/ports/MarketDataProvider";
import { PreviewWatchlistYahooProfileResponseSchema } from "@/shared/contracts/profile-enrichment.contract";

const FULL_YAHOO_PROFILE: MarketInstrumentProfileData = {
  shortName: "Vanguard FTSE All-World UCITS ETF",
  currency: "EUR",
  assetManager: "Vanguard",
  category: "Renta Variable Global",
  terBps: 22,
  aumMillions: 29_450,
  aumCurrency: "EUR",
  dividendYieldBps: 165,
  description: "ETF UCITS de réplica física sobre FTSE All-World.",
};

describe("WatchlistProfileEnricher (Spec 19 — S50)", () => {
  it("marca como new y preselecciona los campos vacíos, deshabilitando los campos sin dato en Yahoo", () => {
    const partialYahoo: MarketInstrumentProfileData = {
      ...FULL_YAHOO_PROFILE,
      dividendYieldBps: null,
      description: null,
    };

    const preview = WatchlistProfileEnricher.buildPreview({
      yahooTicker: "vwce.de",
      yahooProfile: partialYahoo,
      current: {
        assetManager: null,
        category: null,
        terBps: null,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        description: null,
      },
    });

    const validated = PreviewWatchlistYahooProfileResponseSchema.parse(preview);
    expect(validated.yahooTicker).toBe("VWCE.DE");
    expect(validated.shortName).toBe("Vanguard FTSE All-World UCITS ETF");
    expect(validated.currency).toBe("EUR");
    expect(validated.availableCount).toBe(4);
    expect(validated.totalCount).toBe(6);
    expect(validated.fields.map((f) => f.key)).toEqual([
      "assetManager",
      "category",
      "terBps",
      "aum",
      "dividendYieldBps",
      "description",
    ]);

    const byKey = new Map(validated.fields.map((f) => [f.key, f]));
    expect(byKey.get("assetManager")).toMatchObject({
      label: "Gestora",
      currentDisplay: null,
      yahooDisplay: "Vanguard",
      status: "new",
      selectable: true,
      defaultSelected: true,
    });
    expect(byKey.get("terBps")).toMatchObject({
      label: "TER anual",
      currentDisplay: null,
      yahooDisplay: "0,22%",
      status: "new",
      selectable: true,
      defaultSelected: true,
    });
    expect(byKey.get("aum")).toMatchObject({
      label: "Patrimonio (AUM)",
      currentDisplay: null,
      yahooDisplay: "29.450 M€",
      status: "new",
      selectable: true,
      defaultSelected: true,
    });
    expect(byKey.get("dividendYieldBps")).toMatchObject({
      label: "Rentabilidad por dividendo",
      currentDisplay: null,
      yahooDisplay: null,
      status: "unavailable",
      selectable: false,
      defaultSelected: false,
    });
    expect(byKey.get("description")).toMatchObject({
      status: "unavailable",
      selectable: false,
      defaultSelected: false,
    });
  });

  it("protege datos manuales existentes marcando conflict desmarcado y unchanged no seleccionable", () => {
    const preview = WatchlistProfileEnricher.buildPreview({
      yahooTicker: "VWCE.DE",
      yahooProfile: {
        ...FULL_YAHOO_PROFILE,
        dividendYieldBps: null,
      },
      current: {
        assetManager: "Vanguard",
        category: "Global Manual",
        terBps: null,
        aumMillions: 25_000,
        aumCurrency: "EUR",
        dividendYieldBps: 180,
        description: "   ",
      },
    });

    const byKey = new Map(preview.fields.map((f) => [f.key, f]));

    expect(byKey.get("assetManager")).toMatchObject({
      status: "unchanged",
      selectable: false,
      defaultSelected: false,
      currentDisplay: "Vanguard",
      yahooDisplay: "Vanguard",
    });
    expect(byKey.get("category")).toMatchObject({
      status: "conflict",
      selectable: true,
      defaultSelected: false,
      currentDisplay: "Global Manual",
      yahooDisplay: "Renta Variable Global",
    });
    expect(byKey.get("terBps")).toMatchObject({
      status: "new",
      selectable: true,
      defaultSelected: true,
    });
    expect(byKey.get("aum")).toMatchObject({
      status: "conflict",
      selectable: true,
      defaultSelected: false,
      currentDisplay: "25.000 M€",
      yahooDisplay: "29.450 M€",
    });
    expect(byKey.get("dividendYieldBps")).toMatchObject({
      status: "unavailable",
      selectable: false,
      defaultSelected: false,
      currentDisplay: "1,80%",
      yahooDisplay: null,
    });
    expect(byKey.get("description")).toMatchObject({
      status: "new",
      selectable: true,
      defaultSelected: true,
      currentDisplay: null,
    });
  });

  it("evalúa igualdad compuesta de AUM incluyendo divisa y fallback a currency del perfil", () => {
    const sameAum = WatchlistProfileEnricher.buildPreview({
      yahooTicker: "VWCE.DE",
      yahooProfile: {
        ...FULL_YAHOO_PROFILE,
        aumCurrency: null,
        currency: "eur",
      },
      current: {
        assetManager: null,
        category: null,
        terBps: null,
        aumMillions: 29_450,
        aumCurrency: "eur",
        dividendYieldBps: null,
        description: null,
      },
    });
    expect(sameAum.fields.find((f) => f.key === "aum")).toMatchObject({
      status: "unchanged",
      selectable: false,
      defaultSelected: false,
      yahooDisplay: "29.450 M€",
    });
    expect(sameAum.proposedPatch.aumCurrency).toBe("EUR");

    const diffCurrency = WatchlistProfileEnricher.buildPreview({
      yahooTicker: "VWCE.DE",
      yahooProfile: FULL_YAHOO_PROFILE,
      current: {
        assetManager: null,
        category: null,
        terBps: null,
        aumMillions: 29_450,
        aumCurrency: "USD",
        dividendYieldBps: null,
        description: null,
      },
    });
    expect(diffCurrency.fields.find((f) => f.key === "aum")).toMatchObject({
      status: "conflict",
      selectable: true,
      defaultSelected: false,
      currentDisplay: "29.450 M$",
      yahooDisplay: "29.450 M€",
    });
  });

  it("jamás incluye ni modifica notes, tags ni links en fields o proposedPatch", () => {
    const preview = WatchlistProfileEnricher.buildPreview({
      yahooTicker: "VWCE.DE",
      yahooProfile: FULL_YAHOO_PROFILE,
      current: {
        assetManager: null,
        category: null,
        terBps: null,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        description: null,
      },
    });

    const fieldKeys = new Set<string>(preview.fields.map((f) => f.key));
    const patchKeys = new Set<string>(Object.keys(preview.proposedPatch));

    for (const forbidden of ["notes", "tags", "links"]) {
      expect(fieldKeys.has(forbidden)).toBe(false);
      expect(patchKeys.has(forbidden)).toBe(false);
    }
  });
});
