import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstrumentComparisonRowDto } from "@/shared/contracts/instruments.contract";
import type { WatchlistComparisonRowDto } from "@/shared/contracts/watchlist.contract";
import { ComparisonExcelTable } from "@/ui/components/domain/historical/ComparisonExcelTable";

afterEach(() => {
  cleanup();
});

const MSCI_ROW: InstrumentComparisonRowDto = {
  instrument: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "MSCI World (EUR, Acumulación)",
    isinOrTicker: "NDDUWI · Índice neto EUR",
    yahooTicker: null,
    type: "index",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: "msci_world_eur",
    isBenchmark: true,
    notes: null,
    annualYearsCount: 3,
    monthlyRecordsCount: 0,
    firstYear: 2023,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  cellsByYear: {
    "2023": {
      year: 2023,
      returnBps: 1960,
      origin: "explicit",
      source: "system_seed",
    },
    "2024": {
      year: 2024,
      returnBps: 2660,
      origin: "explicit",
      source: "system_seed",
    },
    "2025": {
      year: 2025,
      returnBps: 677,
      origin: "explicit",
      source: "system_seed",
    },
  },
  base100ByYear: { "2023": 119.6, "2024": 151.41, "2025": 161.66 },
  summary: {
    yearsWithData: 3,
    positiveYearsCount: 3,
    cagrBps: 1736,
    bestYear: { year: 2024, returnBps: 2660 },
    worstYear: { year: 2025, returnBps: 677 },
    positiveYearsRatio: 1,
  },
};

const FIDELITY_ROW: InstrumentComparisonRowDto = {
  instrument: {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Fidelity MSCI World Index",
    isinOrTicker: "IE00BYX5NX33",
    yahooTicker: null,
    type: "fund",
    linkedVehicleId: "33333333-3333-4333-8333-333333333333",
    linkedVehicleName: "Fidelity World Cartera",
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 2,
    monthlyRecordsCount: 0,
    firstYear: 2024,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  cellsByYear: {
    "2023": {
      year: 2023,
      returnBps: null,
      origin: "missing",
      source: null,
    },
    "2024": {
      year: 2024,
      returnBps: -1295,
      origin: "explicit",
      source: "manual",
    },
    "2025": {
      year: 2025,
      returnBps: 662,
      origin: "explicit",
      source: "manual",
    },
  },
  base100ByYear: { "2023": null, "2024": 87.05, "2025": 92.81 },
  summary: {
    yearsWithData: 2,
    positiveYearsCount: 1,
    cagrBps: -366,
    bestYear: { year: 2025, returnBps: 662 },
    worstYear: { year: 2024, returnBps: -1295 },
    positiveYearsRatio: 0.5,
  },
};

const WATCHLIST_ROW: WatchlistComparisonRowDto = {
  instrument: {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Fidelity MSCI World Watchlist",
    isin: "IE00BYX5NX33",
    ticker: "FMWI",
    yahooTicker: null,
    morningstarId: "F00000X06T",
    type: "fund",
    assetManager: "Fidelity International",
    category: null,
    aumMillions: null,
    aumCurrency: null,
    dividendYieldBps: null,
    terBps: 12,
    benchmarkInstrumentId: MSCI_ROW.instrument.id,
    benchmarkInstrumentName: MSCI_ROW.instrument.name,
    benchmarkLabel: null,
    linkedVehicleId: null,
    inPortfolio: true,
    matchedVehicleId: "33333333-3333-4333-8333-333333333333",
    matchedVehicleName: "Fidelity World Cartera",
    benchmarkKey: null,
    isBenchmark: false,
    description: null,
    notes: null,
    links: [],
    tags: ["RV Global", "Bajo TER"],
    annualYearsCount: 2,
    monthlyRecordsCount: 0,
    firstYear: 2024,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  cellsByYear: FIDELITY_ROW.cellsByYear,
  base100ByYear: FIDELITY_ROW.base100ByYear,
  summary: FIDELITY_ROW.summary,
};

const YEARS_ASC = [2023, 2024, 2025];

describe("ComparisonExcelTable", () => {
  it("renderiza filas de instrumentos con enlaces clickables a /analysis/:id, años descendentes, badge Referencia y N/D", () => {
    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[MSCI_ROW, FIDELITY_ROW]}
          isLoading={false}
          getInstrumentDetailPath={(inst) => `/analysis/${inst.id}`}
          onAddYear={vi.fn()}
          onSaveCell={vi.fn()}
          onDeleteCell={vi.fn()}
          onEditAnnualReturns={vi.fn()}
          onEditMonthlyReturns={vi.fn()}
          onImportCsv={vi.fn()}
          onEditMetadata={vi.fn()}
          onDeleteInstrument={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText("Rentabilidades anuales por instrumento"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Haz clic en cualquier celda de año para editar · Clic en el nombre para ver el detalle mensual",
      ),
    ).toBeInTheDocument();

    const msciLink = screen.getByRole("link", {
      name: "MSCI World (EUR, Acumulación)",
    });
    expect(msciLink).toHaveAttribute(
      "href",
      `/analysis/${MSCI_ROW.instrument.id}`,
    );

    const fidelityLink = screen.getByRole("link", {
      name: "Fidelity MSCI World Index",
    });
    expect(fidelityLink).toHaveAttribute(
      "href",
      `/analysis/${FIDELITY_ROW.instrument.id}`,
    );

    const headers = screen
      .getAllByRole("columnheader")
      .map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      "Instrumento",
      "2025",
      "2024",
      "2023",
      "CAGR",
      "Mejor año",
      "Peor año",
      "% Años +",
      "Acciones",
    ]);

    expect(screen.getByText("Referencia")).toBeInTheDocument();
    expect(screen.getByText("Fondo")).toBeInTheDocument();
    expect(screen.getByText("+17,36%")).toBeInTheDocument();
    expect(screen.getByText("100,0%")).toBeInTheDocument();
    expect(screen.getByText("50,0%")).toBeInTheDocument();
    expect(screen.getByText("N/D")).toBeInTheDocument();
  });

  it("renderiza metadatos de Watchlist (En cartera, TER, #etiquetas), enlace a ficha y Copiar histórico a Análisis (oculto en índices)", async () => {
    const user = userEvent.setup();
    const onSelectTag = vi.fn();
    const onEditMetadata = vi.fn();
    const onEditAnnualReturns = vi.fn();
    const onDeleteInstrument = vi.fn();
    const onCopyToAnalysis = vi.fn();
    const onViewDetail = vi.fn();

    const msciWatchlistRow: WatchlistComparisonRowDto = {
      ...WATCHLIST_ROW,
      instrument: {
        ...WATCHLIST_ROW.instrument,
        id: MSCI_ROW.instrument.id,
        name: "MSCI World (EUR, Acumulación)",
        type: "index",
        isBenchmark: true,
        benchmarkKey: "msci_world_eur",
        inPortfolio: false,
        terBps: null,
        tags: [],
      },
    };

    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[msciWatchlistRow, WATCHLIST_ROW]}
          isLoading={false}
          subtitle="Haz clic en cualquier celda de año para editar"
          getInstrumentDetailPath={(inst) => `/watchlist/${inst.id}`}
          onAddYear={vi.fn()}
          onSaveCell={vi.fn()}
          onDeleteCell={vi.fn()}
          onViewDetail={onViewDetail}
          viewDetailLabel="Ver ficha completa"
          onCopyToAnalysis={onCopyToAnalysis}
          onEditAnnualReturns={onEditAnnualReturns}
          onEditMetadata={onEditMetadata}
          editMetadataLabel="Editar ficha"
          onDeleteInstrument={onDeleteInstrument}
          deleteLabel="Eliminar de Watchlist"
          onSelectTag={onSelectTag}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: "Fidelity MSCI World Watchlist" }),
    ).toHaveAttribute("href", `/watchlist/${WATCHLIST_ROW.instrument.id}`);
    expect(screen.getByText("En cartera")).toBeInTheDocument();
    expect(screen.getByText("TER 0,12%")).toBeInTheDocument();

    const tagBtn = screen.getByRole("button", { name: "#RV Global" });
    await user.click(tagBtn);
    expect(onSelectTag).toHaveBeenCalledWith("RV Global");

    // En MSCI World (benchmark/índice): sin Copiar histórico a Análisis
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para MSCI World \(EUR, Acumulación\)/i,
      }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Ver ficha completa" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    // En Fidelity (fondo): incluye Ver ficha completa y Copiar histórico a Análisis
    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Watchlist/i,
      }),
    );

    expect(
      screen.getByRole("menuitem", { name: "Ver ficha completa" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar ficha" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar anuales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Eliminar de Watchlist" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("menuitem", { name: "Copiar histórico a Análisis" }),
    );
    expect(onCopyToAnalysis).toHaveBeenCalledWith(WATCHLIST_ROW.instrument);
  });

  it("abre popover inline al hacer clic en una celda con dato, valida Zod, guarda y permite eliminar dato", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn(async () => {});
    const onDeleteCell = vi.fn(async () => {});

    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[MSCI_ROW, FIDELITY_ROW]}
          isLoading={false}
          getInstrumentDetailPath={(inst) => `/analysis/${inst.id}`}
          onAddYear={vi.fn()}
          onSaveCell={onSaveCell}
          onDeleteCell={onDeleteCell}
          onEditAnnualReturns={vi.fn()}
          onEditMonthlyReturns={vi.fn()}
          onImportCsv={vi.fn()}
          onEditMetadata={vi.fn()}
          onDeleteInstrument={vi.fn()}
        />
      </MemoryRouter>,
    );

    const cellTrigger = screen.getByRole("button", {
      name: /Editar rentabilidad de Fidelity MSCI World Index en 2025/i,
    });
    await user.click(cellTrigger);

    const popover = screen.getByRole("dialog");
    expect(
      within(popover).getByText("Fidelity MSCI World Index · 2025"),
    ).toBeInTheDocument();
    expect(
      within(popover).getByText(/Origen actual:\s*Manual/i),
    ).toBeInTheDocument();

    const input = within(popover).getByLabelText(/Rentabilidad anual/i);
    expect(input).toHaveValue("+6,62");

    await user.clear(input);
    await user.type(input, "-150");
    await user.click(within(popover).getByRole("button", { name: "Guardar" }));

    expect(within(popover).getByRole("alert")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(onSaveCell).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "+7,15");
    await user.click(within(popover).getByRole("button", { name: "Guardar" }));

    expect(onSaveCell).toHaveBeenCalledWith(
      FIDELITY_ROW.instrument.id,
      2025,
      715,
    );

    await user.click(cellTrigger);
    const popover2 = screen.getByRole("dialog");
    await user.click(
      within(popover2).getByRole("button", { name: "Eliminar dato" }),
    );
    expect(onDeleteCell).toHaveBeenCalledWith(FIDELITY_ROW.instrument.id, 2025);
  });

  it("permite introducir un nuevo dato en una celda N/D sin mostrar botón Eliminar dato", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn(async () => {});

    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[FIDELITY_ROW]}
          isLoading={false}
          getInstrumentDetailPath={(inst) => `/analysis/${inst.id}`}
          onAddYear={vi.fn()}
          onSaveCell={onSaveCell}
          onDeleteCell={vi.fn()}
          onEditAnnualReturns={vi.fn()}
          onEditMonthlyReturns={vi.fn()}
          onImportCsv={vi.fn()}
          onEditMetadata={vi.fn()}
          onDeleteInstrument={vi.fn()}
        />
      </MemoryRouter>,
    );

    const ndTrigger = screen.getByRole("button", {
      name: /Editar rentabilidad de Fidelity MSCI World Index en 2023/i,
    });
    await user.click(ndTrigger);

    const popover = screen.getByRole("dialog");
    expect(
      within(popover).getByText(/Origen actual:\s*Sin dato/i),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByRole("button", { name: "Eliminar dato" }),
    ).not.toBeInTheDocument();

    const input = within(popover).getByLabelText(/Rentabilidad anual/i);
    await user.type(input, "5,25");
    await user.click(within(popover).getByRole("button", { name: "Guardar" }));

    expect(onSaveCell).toHaveBeenCalledWith(
      FIDELITY_ROW.instrument.id,
      2023,
      525,
    );
  });

  it("dispara + Añadir año, icono lápiz y menú ⋯ ampliado omitiendo Eliminar en MSCI World", async () => {
    const user = userEvent.setup();
    const onAddYear = vi.fn();
    const onEditAnnualReturns = vi.fn();
    const onEditMonthlyReturns = vi.fn();
    const onImportCsv = vi.fn();
    const onViewDetail = vi.fn();
    const onEditMetadata = vi.fn();
    const onDeleteInstrument = vi.fn();

    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[MSCI_ROW, FIDELITY_ROW]}
          isLoading={false}
          getInstrumentDetailPath={(inst) => `/analysis/${inst.id}`}
          onAddYear={onAddYear}
          onSaveCell={vi.fn()}
          onDeleteCell={vi.fn()}
          onEditAnnualReturns={onEditAnnualReturns}
          onEditMonthlyReturns={onEditMonthlyReturns}
          onImportCsv={onImportCsv}
          onViewDetail={onViewDetail}
          onEditMetadata={onEditMetadata}
          onDeleteInstrument={onDeleteInstrument}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    expect(onAddYear).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", {
        name: /Editar anuales de Fidelity MSCI World Index/i,
      }),
    );
    expect(onEditAnnualReturns).toHaveBeenCalledWith(FIDELITY_ROW.instrument);

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para MSCI World \(EUR, Acumulación\)/i,
      }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Ver detalle mensual" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar anuales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar mensuales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Importar CSV" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Editar metadatos" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Eliminar" }),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Editar mensuales" }));
    expect(onEditMonthlyReturns).toHaveBeenCalledWith(FIDELITY_ROW.instrument);

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Importar CSV" }));
    expect(onImportCsv).toHaveBeenCalledWith(FIDELITY_ROW.instrument);

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Ver detalle mensual" }),
    );
    expect(onViewDetail).toHaveBeenCalledWith(FIDELITY_ROW.instrument);

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Editar metadatos" }));
    expect(onEditMetadata).toHaveBeenCalledWith(FIDELITY_ROW.instrument);

    await user.click(
      screen.getByRole("button", {
        name: /Acciones para Fidelity MSCI World Index/i,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Eliminar" }));
    expect(onDeleteInstrument).toHaveBeenCalledWith(FIDELITY_ROW.instrument);
  });

  it("muestra EmptyState con CTA Limpiar búsqueda cuando no hay coincidencias", async () => {
    const user = userEvent.setup();
    const onClearSearch = vi.fn();

    render(
      <MemoryRouter>
        <ComparisonExcelTable
          years={YEARS_ASC}
          rows={[]}
          isLoading={false}
          searchQuery="noexiste"
          onClearSearch={onClearSearch}
          onAddYear={vi.fn()}
          onSaveCell={vi.fn()}
          onDeleteCell={vi.fn()}
          onEditAnnualReturns={vi.fn()}
          onEditMonthlyReturns={vi.fn()}
          onImportCsv={vi.fn()}
          onEditMetadata={vi.fn()}
          onDeleteInstrument={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Sin coincidencias/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Limpiar búsqueda/i }));
    expect(onClearSearch).toHaveBeenCalledTimes(1);
  });
});
