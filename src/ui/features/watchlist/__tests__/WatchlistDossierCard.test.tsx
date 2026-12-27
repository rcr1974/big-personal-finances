import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { WatchlistDossierCard } from "@/ui/features/watchlist/WatchlistDossierCard";

afterEach(() => {
  cleanup();
});

const FULL_INSTRUMENT: WatchlistInstrumentDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Fidelity MSCI World Index Fund",
  isin: "IE00BYX5NX33",
  ticker: "FMWI",
  yahooTicker: "0P000185P2.F",
  morningstarId: "F00000X06T",
  type: "fund",
  assetManager: "Fidelity International",
  category: "RV Global Cap. Grande Blend",
  aumMillions: 29450,
  aumCurrency: "EUR",
  dividendYieldBps: 185,
  terBps: 12,
  benchmarkInstrumentId: "11111111-1111-4111-8111-111111111111",
  benchmarkInstrumentName: "MSCI World (EUR, Acumulación)",
  benchmarkLabel: null,
  linkedVehicleId: null,
  inPortfolio: true,
  matchedVehicleId: "44444444-4444-4444-8444-444444444444",
  matchedVehicleName: "Fidelity World Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  description:
    "Fondo indexado de réplica física con exposición diversificada a renta variable global.",
  notes: "Menor comisión para posición core global; revisar tracking difference.",
  links: [
    {
      id: "55555555-5555-4555-8555-555555555555",
      provider: "morningstar",
      label: "Morningstar",
      url: "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
      sortOrder: 0,
    },
    {
      id: "66666666-6666-4666-8666-666666666666",
      provider: "finect",
      label: "Finect",
      url: "https://www.finect.com/fondos-inversion/IE00BYX5NX33",
      sortOrder: 1,
    },
  ],
  tags: ["RV Global", "Core", "Bajo TER"],
  annualYearsCount: 8,
  monthlyRecordsCount: 33,
  firstYear: 2019,
  lastYear: 2026,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("WatchlistDossierCard", () => {
  it("renderiza ficha completa (ISIN, Ticker, Morningstar ID, Gestora, Categoría, TER, Patrimonio AUM, Dividendo, Benchmark, Descripción, Notas, Etiquetas y Enlaces seguros)", () => {
    render(<WatchlistDossierCard instrument={FULL_INSTRUMENT} />);

    expect(screen.getByText("IE00BYX5NX33")).toBeInTheDocument();
    expect(screen.getByText("FMWI")).toBeInTheDocument();
    expect(screen.getByText("0P000185P2.F")).toBeInTheDocument();
    expect(screen.getByText("F00000X06T")).toBeInTheDocument();
    expect(screen.getByText("Fidelity International")).toBeInTheDocument();
    expect(screen.getByText("RV Global Cap. Grande Blend")).toBeInTheDocument();
    expect(screen.getByText("0,12%")).toBeInTheDocument();
    expect(screen.getByText("29.450 M€")).toBeInTheDocument();
    expect(screen.getByText("1,85%")).toBeInTheDocument();
    expect(
      screen.getByText("MSCI World (EUR, Acumulación)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Fondo indexado de réplica física/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Menor comisión para posición core global/i),
    ).toBeInTheDocument();

    expect(screen.getByText("#RV Global")).toBeInTheDocument();
    expect(screen.getByText("#Core")).toBeInTheDocument();
    expect(screen.getByText("#Bajo TER")).toBeInTheDocument();

    const morningstarLink = screen.getByRole("link", { name: /Morningstar/i });
    expect(morningstarLink).toHaveAttribute(
      "href",
      "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
    );
    expect(morningstarLink).toHaveAttribute("target", "_blank");
    expect(morningstarLink).toHaveAttribute("rel", "noopener noreferrer");

    const finectLink = screen.getByRole("link", { name: /Finect/i });
    expect(finectLink).toHaveAttribute(
      "href",
      "https://www.finect.com/fondos-inversion/IE00BYX5NX33",
    );
    expect(finectLink).toHaveAttribute("target", "_blank");
    expect(finectLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("omite como defensa en profundidad cualquier enlace cuya URL no sea https:// segura", () => {
    const withUnsafeLink: WatchlistInstrumentDto = {
      ...FULL_INSTRUMENT,
      links: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          provider: "other",
          label: "Enlace inseguro JS",
          url: "javascript:alert(1)",
          sortOrder: 0,
        },
        {
          id: "88888888-8888-4888-8888-888888888888",
          provider: "other",
          label: "Enlace HTTP",
          url: "http://example.com/fund",
          sortOrder: 1,
        },
        FULL_INSTRUMENT.links[0]!,
      ],
    };

    render(<WatchlistDossierCard instrument={withUnsafeLink} />);

    expect(screen.queryByRole("link", { name: /Enlace inseguro JS/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Enlace HTTP/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Morningstar/i })).toBeInTheDocument();
  });

  it("muestra fallbacks limpios (— y estados vacíos) cuando los campos opcionales son nulos o vacíos", () => {
    const minimal: WatchlistInstrumentDto = {
      ...FULL_INSTRUMENT,
      isin: null,
      ticker: null,
      yahooTicker: null,
      morningstarId: null,
      assetManager: null,
      category: null,
      aumMillions: null,
      aumCurrency: null,
      dividendYieldBps: null,
      terBps: null,
      benchmarkInstrumentId: null,
      benchmarkInstrumentName: null,
      benchmarkLabel: "MSCI ACWI Net EUR",
      description: null,
      notes: null,
      tags: [],
      links: [],
    };

    render(<WatchlistDossierCard instrument={minimal} />);

    expect(screen.getByText("MSCI ACWI Net EUR")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(9);
    expect(screen.getByText("Sin descripción registrada.")).toBeInTheDocument();
    expect(screen.getByText("Sin notas personales.")).toBeInTheDocument();
    expect(screen.getByText("Sin etiquetas.")).toBeInTheDocument();
    expect(screen.getByText("Sin enlaces externos.")).toBeInTheDocument();
  });

  it("muestra skeletons estructurados en estado Loading", () => {
    render(<WatchlistDossierCard instrument={null} isLoading={true} />);

    expect(
      screen.getByRole("status", { name: /Cargando ficha del instrumento/i }),
    ).toBeInTheDocument();
  });
});
