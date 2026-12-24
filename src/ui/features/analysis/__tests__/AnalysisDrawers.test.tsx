import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AnalysisInstrumentDto,
  InstrumentDetailYearRowDto,
} from "@/shared/contracts/instruments.contract";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { AddYearBatchDrawer } from "@/ui/components/domain/historical/AddYearBatchDrawer";
import { InstrumentFormDrawer } from "@/ui/features/analysis/InstrumentFormDrawer";
import { ManualReturnsDrawer } from "@/ui/components/domain/historical/ManualReturnsDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MSCI_ID = "11111111-1111-4111-8111-111111111111";
const FUND_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_ID = "33333333-3333-4333-8333-333333333333";
const VEHICLE_FREE_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_MSCI: AnalysisInstrumentDto = {
  id: MSCI_ID,
  name: "MSCI World (EUR, Acumulación)",
  isinOrTicker: "NDDUWI · Índice neto EUR",
  yahooTicker: null,
  type: "index",
  linkedVehicleId: null,
  linkedVehicleName: null,
  benchmarkKey: "msci_world_eur",
  isBenchmark: true,
  notes: null,
  annualYearsCount: 2,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SAMPLE_FUND: AnalysisInstrumentDto = {
  id: FUND_ID,
  name: "Fidelity MSCI World Index",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  linkedVehicleId: VEHICLE_ID,
  linkedVehicleName: "Fidelity Cartera",
  benchmarkKey: null,
  isBenchmark: false,
  notes: "Fondo global",
  annualYearsCount: 2,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2025,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const VEHICLES_RESPONSE: ListVehiclesResponseDto = {
  vehicles: [
    {
      id: VEHICLE_ID,
      name: "Fidelity Cartera",
      isinOrTicker: "IE00BYX5NX33",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1000000,
      currentValueCents: 1200000,
      startMonth: "2025-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: false,
      archivedAt: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    },
    {
      id: VEHICLE_FREE_ID,
      name: "Vanguard S&P 500 UCITS",
      isinOrTicker: "IE00BFMXXD54",
      yahooTicker: "VUAA.DE",
      type: "etf",
      institution: "Interactive Brokers",
      initialValueCents: 500000,
      currentValueCents: 600000,
      startMonth: "2025-01",
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      hasHistory: false,
      archivedAt: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    },
  ],
  totalActiveValueCents: 1800000,
  availableInstitutions: ["MyInvestor", "Interactive Brokers"],
};

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("InstrumentFormDrawer", () => {
  it("restringe el alta a vehículos de Cartera sin análisis aún, pre-rellena nombre/ISIN/tipo y exige selección con Zod", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <InstrumentFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        usedVehicleIds={[VEHICLE_ID]}
        onSubmit={onSubmit}
      />,
    );

    // Enviar sin seleccionar vehículo → error Zod
    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    expect(
      await screen.findByText(/Selecciona un vehículo de tu Cartera/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Abrir selector de vehículo: Fidelity Cartera (usado) NO debe aparecer, solo Vanguard S&P 500
    const vehicleTrigger = screen.getByLabelText(/Vehículo de tu Cartera/i);
    await user.click(vehicleTrigger);
    expect(
      screen.queryByRole("option", { name: /Fidelity Cartera/i }),
    ).not.toBeInTheDocument();
    const freeOption = await screen.findByRole("option", {
      name: /Vanguard S&P 500 UCITS/i,
    });
    await user.click(freeOption);

    // Pre-rellena nombre, ISIN, ticker Yahoo y tipo automáticamente
    expect(screen.getByLabelText(/Nombre del instrumento/i)).toHaveValue(
      "Vanguard S&P 500 UCITS",
    );
    expect(screen.getByLabelText(/^ISIN/i)).toHaveValue("IE00BFMXXD54");
    expect(
      screen.getByLabelText(/Ticker Yahoo Finance/i),
    ).toHaveValue("VUAA.DE");

    await user.type(screen.getByLabelText(/Notas/i), "Acumulación EUR");

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Vanguard S&P 500 UCITS",
        isinOrTicker: "IE00BFMXXD54",
        yahooTicker: "VUAA.DE",
        type: "etf",
        linkedVehicleId: VEHICLE_FREE_ID,
        notes: "Acumulación EUR",
      });
    });
  });

  it("no sobrescribe el nombre personalizado si el usuario lo escribió antes de elegir vehículo", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <InstrumentFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        usedVehicleIds={[VEHICLE_ID]}
        onSubmit={onSubmit}
      />,
    );

    await user.type(
      screen.getByLabelText(/Nombre del instrumento/i),
      "Nombre Personalizado ETF",
    );
    await user.click(screen.getByLabelText(/Vehículo de tu Cartera/i));
    await user.click(
      await screen.findByRole("option", { name: /Vanguard S&P 500 UCITS/i }),
    );

    expect(screen.getByLabelText(/Nombre del instrumento/i)).toHaveValue(
      "Nombre Personalizado ETF",
    );
    expect(screen.getByLabelText(/^ISIN/i)).toHaveValue("IE00BFMXXD54");
    expect(
      screen.getByLabelText(/Ticker Yahoo Finance/i),
    ).toHaveValue("VUAA.DE");

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Nombre Personalizado ETF",
          isinOrTicker: "IE00BFMXXD54",
          yahooTicker: "VUAA.DE",
          type: "etf",
          linkedVehicleId: VEHICLE_FREE_ID,
        }),
      );
    });
  });

  it("permite crear un Índice de referencia (type = index, linkedVehicleId = null) con validación Zod", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(
          JSON.stringify({
            vehicles: [],
            totalActiveValueCents: 0,
            availableInstitutions: [],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    renderWithQueryClient(
      <InstrumentFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        usedVehicleIds={[]}
        onSubmit={onSubmit}
      />,
    );

    // Aviso informativo cuando no hay vehículos disponibles
    expect(
      await screen.findByText(/no hay vehículos disponibles/i),
    ).toBeInTheDocument();

    // Cambiar a modo Índice de referencia
    await user.click(
      screen.getByRole("button", { name: /Índice de referencia/i }),
    );

    expect(
      screen.queryByLabelText(/Vehículo de tu Cartera/i),
    ).not.toBeInTheDocument();

    // Enviar vacío → error Zod de nombre
    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );
    const nameInput = screen.getByLabelText(/Nombre del índice/i);
    expect(
      await screen.findByText("El nombre es obligatorio"),
    ).toBeInTheDocument();
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(nameInput, "S&P 500 Net EUR");
    await user.type(screen.getByLabelText(/^ISIN/i), "SPX");
    await user.type(screen.getByLabelText(/Ticker Yahoo Finance/i), "^gspc");
    await user.type(screen.getByLabelText(/Notas/i), "Referencia EE. UU.");

    await user.click(
      screen.getByRole("button", { name: "Crear instrumento" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: "S&P 500 Net EUR",
        isinOrTicker: "SPX",
        yahooTicker: "^GSPC",
        type: "index",
        linkedVehicleId: null,
        notes: "Referencia EE. UU.",
      });
    });
  });

  it("precarga datos en modo edición y preserva vínculo a vehículo", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        new Response(JSON.stringify(VEHICLES_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <InstrumentFormDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_FUND}
        usedVehicleIds={[VEHICLE_ID]}
        onSubmit={onSubmit}
      />,
    );

    const nameInput = screen.getByLabelText(/Nombre del instrumento/i);
    expect(nameInput).toHaveValue("Fidelity MSCI World Index");
    await user.clear(nameInput);
    await user.type(nameInput, "Fidelity MSCI World Actualizado");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Fidelity MSCI World Actualizado",
        isinOrTicker: "IE00BYX5NX33",
        yahooTicker: null,
        type: "fund",
        linkedVehicleId: VEHICLE_ID,
        notes: "Fondo global",
      });
    });
  });
});

describe("ManualReturnsDrawer (pestaña Anuales)", () => {
  const makeEmptyMonths = (year: number) =>
    Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      yearMonth: `${year}-${String(idx + 1).padStart(2, "0")}`,
      closePrice: null,
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing" as const,
      source: null,
    }));

  const EXISTING_YEAR_ROWS: InstrumentDetailYearRowDto[] = [
    {
      year: 2025,
      months: makeEmptyMonths(2025),
      explicitAnnualReturnBps: 662,
      explicitAnnualSource: "manual",
      effectiveAnnualReturnBps: 662,
      annualOrigin: "explicit",
      monthsWithReturnCount: 0,
    },
    {
      year: 2024,
      months: makeEmptyMonths(2024),
      explicitAnnualReturnBps: 2641,
      explicitAnnualSource: "manual",
      effectiveAnnualReturnBps: 2641,
      annualOrigin: "explicit",
      monthsWithReturnCount: 0,
    },
  ];

  it("permite editar, añadir y eliminar años enviando entries + deletions en un lote", async () => {
    const user = userEvent.setup();
    const onSubmitAnnual = vi.fn(async () => {});

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_FUND}
        initialTab="annual"
        yearRows={EXISTING_YEAR_ROWS}
        onSubmitAnnual={onSubmitAnnual}
        onSubmitMonthly={vi.fn()}
      />,
    );

    // Eliminar el año 2024
    await user.click(
      screen.getByRole("button", { name: /Eliminar fila del año 2024/i }),
    );

    // Editar rentabilidad de 2025
    const return2025Input = screen.getByLabelText(
      /Rentabilidad del año 2025/i,
    );
    await user.clear(return2025Input);
    await user.type(return2025Input, "+7,10");

    // Añadir nueva fila para 2026
    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    const yearInputs = screen.getAllByLabelText(/^Año$/i);
    const newYearInput = yearInputs[yearInputs.length - 1]!;
    await user.clear(newYearInput);
    await user.type(newYearInput, "2026");

    const pctInputs = screen.getAllByLabelText(/Rentabilidad/i);
    const newPctInput = pctInputs[pctInputs.length - 1]!;
    await user.type(newPctInput, "+9,50");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmitAnnual).toHaveBeenCalledWith({
        entries: [
          { year: 2025, returnBps: 710 },
          { year: 2026, returnBps: 950 },
        ],
        deletions: [2024],
      });
    });
  });

  it("valida con Zod años duplicados y porcentajes fuera de rango", async () => {
    const user = userEvent.setup();
    const onSubmitAnnual = vi.fn(async () => {});

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_FUND}
        initialTab="annual"
        yearRows={EXISTING_YEAR_ROWS}
        onSubmitAnnual={onSubmitAnnual}
        onSubmitMonthly={vi.fn()}
      />,
    );

    // Introducir porcentaje fuera de rango en 2025
    const return2025Input = screen.getByLabelText(
      /Rentabilidad del año 2025/i,
    );
    await user.clear(return2025Input);
    await user.type(return2025Input, "-150");

    // Añadir fila con año duplicado 2024
    await user.click(screen.getByRole("button", { name: /Añadir año/i }));
    const yearInputs = screen.getAllByLabelText(/^Año$/i);
    const newYearInput = yearInputs[yearInputs.length - 1]!;
    await user.clear(newYearInput);
    await user.type(newYearInput, "2024");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(onSubmitAnnual).not.toHaveBeenCalled();
  });
});

describe("AddYearBatchDrawer", () => {
  it("valida que haya al menos un instrumento con dato y envía el lote atómico por año", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => {});

    render(
      <AddYearBatchDrawer
        open={true}
        onOpenChange={vi.fn()}
        instruments={[SAMPLE_MSCI, SAMPLE_FUND]}
        defaultYear={2026}
        onSubmit={onSubmit}
      />,
    );

    const yearInput = screen.getByLabelText(/^Año$/i);
    expect(yearInput).toHaveValue("2026");

    // Enviar sin ningún instrumento relleno → error Zod
    await user.click(screen.getByRole("button", { name: "Guardar año" }));
    expect(
      await screen.findByText(/Introduce al menos una rentabilidad/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Rellenar un valor inválido → error Zod
    const msciInput = screen.getByLabelText(
      /Rentabilidad de MSCI World \(EUR, Acumulación\)/i,
    );
    await user.type(msciInput, "-120");
    await user.click(screen.getByRole("button", { name: "Guardar año" }));
    expect(msciInput).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();

    // Corregir y rellenar ambos instrumentos
    await user.clear(msciInput);
    await user.type(msciInput, "+8,45");

    const fundInput = screen.getByLabelText(
      /Rentabilidad de Fidelity MSCI World Index/i,
    );
    await user.type(fundInput, "+8,30");

    await user.click(screen.getByRole("button", { name: "Guardar año" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        year: 2026,
        entries: [
          { instrumentId: MSCI_ID, returnBps: 845 },
          { instrumentId: FUND_ID, returnBps: 830 },
        ],
      });
    });
  });
});
