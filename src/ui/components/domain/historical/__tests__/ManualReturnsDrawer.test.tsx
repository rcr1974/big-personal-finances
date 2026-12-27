import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AnalysisInstrumentDto,
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { ManualReturnsDrawer } from "@/ui/components/domain/historical/ManualReturnsDrawer";

afterEach(() => {
  cleanup();
});

const SAMPLE_INSTRUMENT: AnalysisInstrumentDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  linkedVehicleId: null,
  linkedVehicleName: null,
  benchmarkKey: null,
  isBenchmark: false,
  notes: null,
  annualYearsCount: 2,
  monthlyRecordsCount: 2,
  firstYear: 2024,
  lastYear: 2026,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SAMPLE_WATCHLIST_INSTRUMENT: WatchlistInstrumentDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Fidelity MSCI World Index",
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
  benchmarkInstrumentId: null,
  benchmarkInstrumentName: null,
  benchmarkLabel: null,
  linkedVehicleId: null,
  inPortfolio: false,
  matchedVehicleId: null,
  matchedVehicleName: null,
  benchmarkKey: null,
  isBenchmark: false,
  description: null,
  notes: null,
  links: [],
  tags: [],
  annualYearsCount: 1,
  monthlyRecordsCount: 0,
  firstYear: 2024,
  lastYear: 2024,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function makeMonths(
  year: number,
  overrides: Record<number, { price: string | null; bps: number | null }>,
): MonthlyCellDto[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const item = overrides[month];
    const price = item?.price ?? null;
    const bps = item?.bps ?? null;
    return {
      month,
      yearMonth: `${year}-${String(month).padStart(2, "0")}`,
      closePrice: price,
      storedReturnBps: bps,
      effectiveReturnBps: bps,
      returnOrigin: bps !== null ? "stored" : "missing",
      source: price !== null || bps !== null ? "manual" : null,
    };
  });
}

const SAMPLE_YEAR_ROWS: InstrumentDetailYearRowDto[] = [
  {
    year: 2026,
    months: makeMonths(2026, {
      12: { price: "217.572", bps: -298 },
      11: { price: "224.260", bps: -31 },
      1: { price: "213.629", bps: 215 },
    }),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: null,
    annualOrigin: "missing",
    monthsWithReturnCount: 3,
  },
  {
    year: 2025,
    months: makeMonths(
      2025,
      Object.fromEntries(
        Array.from({ length: 12 }, (_, i) => [
          i + 1,
          { price: `${200 + i}.100`, bps: 100 },
        ]),
      ),
    ),
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    effectiveAnnualReturnBps: 1268,
    annualOrigin: "computed_monthly",
    monthsWithReturnCount: 12,
  },
  {
    year: 2024,
    months: makeMonths(2024, {}),
    explicitAnnualReturnBps: 3285,
    explicitAnnualSource: "manual",
    effectiveAnnualReturnBps: 3285,
    annualOrigin: "explicit",
    monthsWithReturnCount: 0,
  },
  {
    year: 2023,
    months: makeMonths(2023, {}),
    explicitAnnualReturnBps: 2210,
    explicitAnnualSource: "manual",
    effectiveAnnualReturnBps: 2210,
    annualOrigin: "explicit",
    monthsWithReturnCount: 0,
  },
];

describe("ManualReturnsDrawer", () => {
  it("en pestaña Anuales (%) precarga solo años explícitos (ignora Compuesto 12m), valida y envía entries + deletions", async () => {
    const user = userEvent.setup();
    const onSubmitAnnual = vi.fn(async () => {});

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_INSTRUMENT}
        initialTab="annual"
        yearRows={SAMPLE_YEAR_ROWS}
        onSubmitAnnual={onSubmitAnnual}
        onSubmitMonthly={vi.fn()}
      />,
    );

    expect(screen.getByText("Editar históricos manuales")).toBeInTheDocument();

    expect(
      screen.queryByLabelText(/Rentabilidad del año 2025/i),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Rentabilidad del año 2024/i)).toHaveValue(
      "+32,85",
    );
    expect(screen.getByLabelText(/Rentabilidad del año 2023/i)).toHaveValue(
      "+22,10",
    );

    await user.click(
      screen.getByRole("button", { name: /Eliminar fila del año 2023/i }),
    );
    const input2024 = screen.getByLabelText(/Rentabilidad del año 2024/i);
    await user.clear(input2024);
    await user.type(input2024, "+33,10");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmitAnnual).toHaveBeenCalledWith({
        entries: [{ year: 2024, returnBps: 3310 }],
        deletions: [2023],
      });
    });
  });

  it("en pestaña Mensuales ordena las 12 filas Dic → Ene con placeholders N/D y envía deletions al vaciar un mes existente", async () => {
    const user = userEvent.setup();
    const onSubmitMonthly = vi.fn(async () => {});

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_INSTRUMENT}
        initialTab="monthly"
        initialYear={2026}
        yearRows={SAMPLE_YEAR_ROWS}
        onSubmitAnnual={vi.fn()}
        onSubmitMonthly={onSubmitMonthly}
      />,
    );

    const monthLabels = screen
      .getAllByTestId("monthly-drawer-row-label")
      .map((el) => el.textContent?.trim());
    expect(monthLabels).toEqual([
      "Dic",
      "Nov",
      "Oct",
      "Sep",
      "Ago",
      "Jul",
      "Jun",
      "May",
      "Abr",
      "Mar",
      "Feb",
      "Ene",
    ]);

    const dicPrice = screen.getByLabelText("Último de Dic 2026");
    const dicReturn = screen.getByLabelText("% var. de Dic 2026");
    const novPrice = screen.getByLabelText("Último de Nov 2026");
    const novReturn = screen.getByLabelText("% var. de Nov 2026");
    const octPrice = screen.getByLabelText("Último de Oct 2026");
    const octReturn = screen.getByLabelText("% var. de Oct 2026");

    expect(dicPrice).toHaveValue("217,572");
    expect(dicReturn).toHaveValue("-2,98");
    expect(octPrice).toHaveAttribute("placeholder", "N/D");
    expect(octReturn).toHaveAttribute("placeholder", "N/D");

    await user.clear(novPrice);
    await user.clear(novReturn);

    await user.type(octPrice, "224,967");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmitMonthly).toHaveBeenCalledWith({
        entries: [
          { yearMonth: "2026-12", closePrice: "217.572", returnBps: -298 },
          { yearMonth: "2026-10", closePrice: "224.967", returnBps: null },
          { yearMonth: "2026-01", closePrice: "213.629", returnBps: 215 },
        ],
        deletions: ["2026-11"],
      });
    });
  });

  it("soporta instrumentos de Watchlist priorizando el ISIN en la descripción", () => {
    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_WATCHLIST_INSTRUMENT}
        initialTab="annual"
        yearRows={SAMPLE_YEAR_ROWS}
        onSubmitAnnual={vi.fn()}
        onSubmitMonthly={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Fidelity MSCI World Index · IE00BYX5NX33"),
    ).toBeInTheDocument();
  });

  it("valida con Zod precios decimales o porcentajes inválidos en pestaña Mensuales sin enviar", async () => {
    const user = userEvent.setup();
    const onSubmitMonthly = vi.fn(async () => {});

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_INSTRUMENT}
        initialTab="monthly"
        initialYear={2026}
        yearRows={SAMPLE_YEAR_ROWS}
        onSubmitAnnual={vi.fn()}
        onSubmitMonthly={onSubmitMonthly}
      />,
    );

    const octPrice = screen.getByLabelText("Último de Oct 2026");
    const octReturn = screen.getByLabelText("% var. de Oct 2026");

    await user.type(octPrice, "0");
    await user.type(octReturn, "-150");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(octPrice).toHaveAttribute("aria-invalid", "true");
    expect(octReturn).toHaveAttribute("aria-invalid", "true");
    expect(onSubmitMonthly).not.toHaveBeenCalled();
  });

  it("muestra banner de error con Reintentar y deshabilita Guardar cambios si falla la carga del histórico", async () => {
    const user = userEvent.setup();
    const onRetryHistory = vi.fn();

    render(
      <ManualReturnsDrawer
        open={true}
        onOpenChange={vi.fn()}
        instrument={SAMPLE_INSTRUMENT}
        initialTab="monthly"
        yearRows={[]}
        historyError="No se pudo cargar el histórico del instrumento."
        onRetryHistory={onRetryHistory}
        onSubmitAnnual={vi.fn()}
        onSubmitMonthly={vi.fn()}
      />,
    );

    expect(
      screen.getByText("No se pudo cargar el histórico del instrumento."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetryHistory).toHaveBeenCalledTimes(1);
  });
});
