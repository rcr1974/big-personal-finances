import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetInstrumentDividendsResponseDto } from "@/shared/contracts/dividends.contract";
import { DividendsAnnualTooltipContent } from "@/ui/components/domain/historical/dividends/DividendsAnnualChart";
import { InstrumentDividendsDetailView } from "@/ui/components/domain/historical/dividends/InstrumentDividendsDetailView";
import {
  formatDividendCurrencyAmount,
  formatSplitFactor,
} from "@/ui/components/domain/historical/dividends/dividends-formatters";

afterEach(() => {
  cleanup();
});

const INSTRUMENT_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_DIVIDENDS_DATA: GetInstrumentDividendsResponseDto = {
  scope: "watchlist",
  instrumentId: INSTRUMENT_ID,
  instrumentName: "Vanguard FTSE All-World High Dividend Yield UCITS ETF",
  yahooTicker: "VHYL.AS",
  hasSnapshot: true,
  fetchedAt: "2026-12-20T10:00:00.000Z",
  fromDate: "2016-01-01",
  toDate: "2026-12-20",
  currency: "EUR",
  isNonEurCurrency: false,
  summary: {
    lastFullYear: {
      year: 2025,
      totalAmountText: "2.184",
      paymentsCount: 4,
      yoyChangeBps: 742,
    },
    cagr5yBps: 685,
    cagrFromYear: 2020,
    cagrToYear: 2025,
    totalPaymentsCount: 40,
    splitsCount: 1,
    firstEventYear: 2016,
  },
  annualRows: [
    {
      year: 2026,
      isCurrentPartialYear: true,
      paymentsCount: 4,
      totalAmountText: "2.312",
      yoyChangeBps: 586,
      payments: [{ date: "2026-12-17", amount: "0.612" }],
    },
    {
      year: 2025,
      isCurrentPartialYear: false,
      paymentsCount: 4,
      totalAmountText: "2.184",
      yoyChangeBps: 742,
      payments: [
        { date: "2025-12-18", amount: "0.582" },
        { date: "2025-09-18", amount: "0.514" },
        { date: "2025-06-19", amount: "0.638" },
        { date: "2025-03-20", amount: "0.45" },
      ],
    },
    {
      year: 2024,
      isCurrentPartialYear: false,
      paymentsCount: 4,
      totalAmountText: "2.0332",
      yoyChangeBps: 415,
      payments: [{ date: "2024-12-19", amount: "0.52" }],
    },
  ],
  splits: [
    {
      date: "2024-06-10",
      numerator: 2,
      denominator: 1,
      splitRatio: "2:1",
    },
  ],
};

describe("dividends-formatters", () => {
  it("formatea importes exactos por divisa y factores de split en es-ES", () => {
    expect(formatDividendCurrencyAmount("2.184", "EUR")).toBe("2,1840 €");
    expect(formatDividendCurrencyAmount("0.45", "EUR")).toBe("0,4500 €");
    expect(formatDividendCurrencyAmount("0.03456", "EUR")).toBe("0,03456 €");
    expect(
      formatDividendCurrencyAmount("2.184", "EUR", { compact: true }),
    ).toBe("2,18 €");
    expect(formatDividendCurrencyAmount("1.5", "USD")).toBe("1,5000 USD");
    expect(formatDividendCurrencyAmount(null, "EUR")).toBe("N/D");

    expect(formatSplitFactor(2, 1)).toBe("×2,00");
    expect(formatSplitFactor(1, 5)).toBe("×0,20");
  });
});

describe("InstrumentDividendsDetailView", () => {
  it("pinta divisa EUR, nota sin IRPF, 3 KPIs, Gráfica 14, tabla anual expandible y splits", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();

    render(
      <InstrumentDividendsDetailView
        data={SAMPLE_DIVIDENDS_DATA}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={onRefresh}
      />,
    );

    // Sub-barra y nota sin IRPF
    expect(screen.getByText("Divisa: EUR")).toBeInTheDocument();
    expect(screen.getByText("Actualizado el 20 dic 2026")).toBeInTheDocument();
    expect(
      screen.getByText(/sin retenciones ni cálculo de IRPF/i),
    ).toBeInTheDocument();

    // 3 KPIs
    expect(
      screen.getByText("Dividendo último año completo (2025)"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("2,1840 €").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("+7,42% YoY")).toBeInTheDocument();
    expect(screen.getByText("4 pagos registrados")).toBeInTheDocument();
    expect(
      screen.getByText("Crecimiento anual compuesto (5A)"),
    ).toBeInTheDocument();
    expect(screen.getByText("+6,85%")).toBeInTheDocument();
    expect(
      screen.getByText("Período 2020–2025 (años completos)"),
    ).toBeInTheDocument();
    expect(screen.getByText("40 pagos")).toBeInTheDocument();
    expect(
      screen.getByText("1 split registrado desde 2016"),
    ).toBeInTheDocument();

    // Gráfica 14
    expect(
      screen.getByText("Evolución anual de dividendos por participación (EUR)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Año completo")).toBeInTheDocument();
    expect(screen.getByText("Año en curso (2026)")).toBeInTheDocument();

    // Tabla anual expandible
    const tables = screen.getAllByRole("table");
    const annualTable = tables[0]!;
    expect(within(annualTable).getByText("En curso")).toBeInTheDocument();
    expect(screen.queryByText("18 dic 2025")).not.toBeInTheDocument();

    await user.click(
      within(annualTable).getByRole("button", { name: /2025/i }),
    );
    expect(screen.getByText("18 dic 2025")).toBeInTheDocument();
    expect(screen.getByText("0,5820 €")).toBeInTheDocument();
    expect(screen.getByText("18 sep 2025")).toBeInTheDocument();
    expect(screen.getByText("0,5140 €")).toBeInTheDocument();

    await user.click(
      within(annualTable).getByRole("button", { name: /2025/i }),
    );
    expect(screen.queryByText("18 dic 2025")).not.toBeInTheDocument();

    // Historial de splits
    const splitsTable = tables[1]!;
    expect(within(splitsTable).getByText("10 jun 2024")).toBeInTheDocument();
    expect(within(splitsTable).getByText("2:1")).toBeInTheDocument();
    expect(within(splitsTable).getByText("×2,00")).toBeInTheDocument();
    expect(
      screen.getByText(/ya incorporan el ajuste por splits/i),
    ).toBeInTheDocument();

    // Botón refrescar
    await user.click(
      screen.getByRole("button", { name: /Consultar dividendos en Yahoo/i }),
    );
    expect(onRefresh).toHaveBeenCalledWith("VHYL.AS");
  });

  it("formatea DividendsAnnualTooltipContent para año completo y año en curso", () => {
    render(
      <DividendsAnnualTooltipContent
        active={true}
        row={SAMPLE_DIVIDENDS_DATA.annualRows[0]}
        currency="EUR"
      />,
    );

    expect(screen.getByText("2026 (En curso)")).toBeInTheDocument();
    expect(screen.getByText("2,3120 €")).toBeInTheDocument();
    expect(screen.getByText("+5,86%")).toBeInTheDocument();
  });

  it("destaca divisa extranjera (USD) y maneja instrumentos de acumulación sin pagos ni splits", () => {
    const usdData: GetInstrumentDividendsResponseDto = {
      ...SAMPLE_DIVIDENDS_DATA,
      currency: "USD",
      isNonEurCurrency: true,
    };

    const { rerender } = render(
      <InstrumentDividendsDetailView
        data={usdData}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );

    const currencyBadge = screen.getByText("Divisa: USD");
    expect(currencyBadge).toHaveClass("bg-warning-soft");
    expect(screen.getByText(/sin conversión a EUR/i)).toBeInTheDocument();

    const accumulatingData: GetInstrumentDividendsResponseDto = {
      ...SAMPLE_DIVIDENDS_DATA,
      summary: {
        lastFullYear: null,
        cagr5yBps: null,
        cagrFromYear: null,
        cagrToYear: null,
        totalPaymentsCount: 0,
        splitsCount: 0,
        firstEventYear: null,
      },
      annualRows: [],
      splits: [],
    };

    rerender(
      <InstrumentDividendsDetailView
        data={accumulatingData}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Sin pagos de dividendos ni splits registrados/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("gestiona Loading, Error con Reintentar y estado sin snapshot con y sin ticker", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onRefresh = vi.fn();

    const { rerender } = render(
      <InstrumentDividendsDetailView
        data={undefined}
        isLoading={true}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
      />,
    );
    expect(
      screen.getByLabelText("Cargando historial de dividendos y splits"),
    ).toBeInTheDocument();

    rerender(
      <InstrumentDividendsDetailView
        data={undefined}
        isLoading={false}
        error="Fallo temporal de servidor"
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
      />,
    );
    expect(screen.getByText("Fallo temporal de servidor")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <InstrumentDividendsDetailView
        data={{
          ...SAMPLE_DIVIDENDS_DATA,
          hasSnapshot: false,
          fetchedAt: null,
          annualRows: [],
          splits: [],
        }}
        isLoading={false}
        error={null}
        isRefreshing={false}
        refreshError={null}
        onRetry={onRetry}
        onRefresh={onRefresh}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: /Consultar dividendos en Yahoo/i }),
    );
    expect(onRefresh).toHaveBeenCalledWith("VHYL.AS");
  });
});
