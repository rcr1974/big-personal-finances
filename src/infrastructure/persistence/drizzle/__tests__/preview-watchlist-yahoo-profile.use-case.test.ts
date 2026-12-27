import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PreviewWatchlistYahooProfileUseCase } from "@/application/use-cases/market-data";
import {
  ExternalMarketDataError,
  NotFoundError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";

const USER_A = "user-s50-wl-a";
const USER_B = "user-s50-wl-b";

describe("PreviewWatchlistYahooProfile y 4 columnas Watchlist sobre SQLite :memory: (Spec 19 — S50)", () => {
  let container: AppContainer;
  let provider: FakeMarketDataProvider;
  let clock: FakeClock;
  let previewUseCase: PreviewWatchlistYahooProfileUseCase;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-20T10:00:00.000Z");
    provider = new FakeMarketDataProvider({
      summaryErrorsBySymbol: {
        "FAIL.XX": new ExternalMarketDataError(
          "MARKET_DATA_UNAVAILABLE",
          "No se ha podido consultar Yahoo Finance.",
          502,
          { symbol: "FAIL.XX" },
        ),
      },
    });
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
      marketDataProvider: provider,
    });
    previewUseCase = new PreviewWatchlistYahooProfileUseCase({
      watchlistInstruments: container.repositories.watchlistInstruments,
      marketDataProvider: provider,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("compara contra BD por instrumentId protegiendo datos manuales, valida BOLA y soporta currentValues de borrador", async () => {
    const instrument = await container.useCases.watchlist.create.execute(
      USER_A,
      {
        name: "Vanguard FTSE All-World",
        type: "etf",
        yahooTicker: "VWCE.DE",
        assetManager: "Vanguard",
        category: "Categoría Manual",
        terBps: null,
        notes: "Mi tesis personal intacta",
        tags: ["core", "global"],
        links: [
          {
            provider: "justetf",
            label: "JustETF",
            url: "https://www.justetf.com/en/etf-profile.html?isin=IE00BK5BQT80",
          },
        ],
      },
    );

    const preview = await previewUseCase.execute(USER_A, {
      yahooTicker: "vwce.de",
      instrumentId: instrument.id,
    });

    expect(preview.yahooTicker).toBe("VWCE.DE");
    expect(preview.availableCount).toBe(6);
    expect(preview.totalCount).toBe(6);

    const byKey = new Map(preview.fields.map((f) => [f.key, f]));
    expect(byKey.get("assetManager")?.status).toBe("unchanged");
    expect(byKey.get("category")).toMatchObject({
      status: "conflict",
      selectable: true,
      defaultSelected: false,
      currentDisplay: "Categoría Manual",
      yahooDisplay: "Renta Variable Global",
    });
    expect(byKey.get("terBps")).toMatchObject({
      status: "new",
      selectable: true,
      defaultSelected: true,
      yahooDisplay: "0,22%",
    });
    expect(byKey.get("aum")).toMatchObject({
      status: "new",
      selectable: true,
      defaultSelected: true,
      yahooDisplay: "29.450 M€",
    });
    expect(byKey.get("dividendYieldBps")).toMatchObject({
      status: "new",
      selectable: true,
      defaultSelected: true,
      yahooDisplay: "1,65%",
    });

    // Aislamiento BOLA: USER_B no puede previsualizar con instrumentId de USER_A
    await expect(
      previewUseCase.execute(USER_B, {
        yahooTicker: "VWCE.DE",
        instrumentId: instrument.id,
      }),
    ).rejects.toThrow(NotFoundError);

    // Flujo de alta en drawer (sin instrumentId, con currentValues en memoria)
    const draftPreview = await previewUseCase.execute(USER_A, {
      yahooTicker: "VWCE.DE",
      currentValues: {
        assetManager: "Gestora Borrador",
        category: null,
        terBps: 22,
        aumMillions: null,
        aumCurrency: null,
        dividendYieldBps: null,
        description: null,
      },
    });
    const draftByKey = new Map(draftPreview.fields.map((f) => [f.key, f]));
    expect(draftByKey.get("assetManager")).toMatchObject({
      status: "conflict",
      defaultSelected: false,
    });
    expect(draftByKey.get("terBps")).toMatchObject({
      status: "unchanged",
      selectable: false,
    });
    expect(draftByKey.get("category")).toMatchObject({
      status: "new",
      defaultSelected: true,
    });

    // Error del proveedor se propaga tipado
    await expect(
      previewUseCase.execute(USER_A, { yahooTicker: "FAIL.XX" }),
    ).rejects.toThrow(ExternalMarketDataError);
  });

  it("persiste y devuelve las 4 columnas nuevas en Create/Update/List/GetWatchlistDetail sin alterar notas, tags ni enlaces", async () => {
    const created = await container.useCases.watchlist.create.execute(USER_A, {
      name: "ETF Enriquecido",
      type: "etf",
      yahooTicker: "VWCE.DE",
      assetManager: "Vanguard",
      category: "Renta Variable Global",
      aumMillions: 29_450,
      aumCurrency: "eur",
      dividendYieldBps: 165,
      terBps: 22,
      notes: "Nota privada",
      tags: ["core"],
      links: [
        {
          provider: "morningstar",
          label: "Ficha",
          url: "https://www.morningstar.es/es/etf/snapshot/snapshot.aspx",
        },
      ],
    });

    expect(created).toMatchObject({
      category: "Renta Variable Global",
      aumMillions: 29_450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
      notes: "Nota privada",
      tags: ["core"],
    });
    expect(created.links).toHaveLength(1);

    const listed = await container.useCases.watchlist.list.execute(USER_A);
    const fromList = listed.instruments.find((i) => i.id === created.id);
    expect(fromList).toMatchObject({
      category: "Renta Variable Global",
      aumMillions: 29_450,
      aumCurrency: "EUR",
      dividendYieldBps: 165,
    });

    const updated = await container.useCases.watchlist.update.execute(
      USER_A,
      created.id,
      {
        category: "RV Global UCITS",
        aumMillions: 31_000,
        aumCurrency: "USD",
        dividendYieldBps: null,
      },
    );
    expect(updated).toMatchObject({
      category: "RV Global UCITS",
      aumMillions: 31_000,
      aumCurrency: "USD",
      dividendYieldBps: null,
      notes: "Nota privada",
      tags: ["core"],
    });
    expect(updated.links).toHaveLength(1);

    const detail = await container.useCases.watchlist.getDetail.execute(
      USER_A,
      created.id,
    );
    expect(detail.instrument).toMatchObject({
      category: "RV Global UCITS",
      aumMillions: 31_000,
      aumCurrency: "USD",
      dividendYieldBps: null,
      notes: "Nota privada",
      tags: ["core"],
    });
    expect(detail.instrument.links).toHaveLength(1);
  });
});
