import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ExecutiveReportResponseDto } from "@/shared/contracts/reports.contract";
import { ExecutivePrintPage } from "@/ui/features/reports/print/ExecutivePrintPage";

const ACC_NOMINA_ID = "11111111-1111-4111-8111-111111111111";
const ACC_AHORRO_ID = "22222222-2222-4222-8222-222222222222";
const VEH_FUND_ID = "33333333-3333-4333-8333-333333333333";
const VEH_LIQ_ID = "44444444-4444-4444-8444-444444444444";
const GOAL_1_ID = "55555555-5555-4555-8555-555555555555";
const GOAL_2_ID = "66666666-6666-4666-8666-666666666666";

function buildFullReportDto(hasData = true): ExecutiveReportResponseDto {
  return {
    hasData,
    period: {
      fromMonth: "2026-01",
      toMonth: "2026-12",
      monthsCount: 12,
      generatedAt: "2026-12-27T10:00:00.000Z",
      hasEstimatedValues: true,
      baselineMonth: "2025-12",
    },
    kpis: {
      netWorthCents: 14285000,
      startNetWorthCents: 11840000,
      periodDeltaCents: 2445000,
      periodDeltaRatio: 0.2065,
      liquidityCents: 2431000,
      liquidityShareRatio: 0.17,
      portfolioCents: 11854000,
      portfolioNetContributedCents: 9922000,
      portfolioGainLossCents: 1932000,
      portfolioGainLossRatio: 0.1947,
      periodIncomeCents: 4627000,
      periodExpenseCents: 3145000,
      periodAdjustmentCents: 0,
      periodNetSavingsCents: 1482000,
      periodSavingsRateRatio: 0.3203,
    },
    netWorthSeries: [
      {
        yearMonth: "2026-01",
        liquidityCents: 2000000,
        portfolioCents: 10000000,
        netWorthCents: 12000000,
        isEstimated: false,
      },
      {
        yearMonth: "2026-12",
        liquidityCents: 2431000,
        portfolioCents: 11854000,
        netWorthCents: 14285000,
        isEstimated: true,
      },
    ],
    savingsSeries: [
      {
        yearMonth: "2026-01",
        incomeCents: 380000,
        expenseCents: 250000,
        netSavingsCents: 130000,
        savingsRateRatio: 0.342,
        isClosed: true,
      },
      {
        yearMonth: "2026-12",
        incomeCents: 400000,
        expenseCents: 280000,
        netSavingsCents: 120000,
        savingsRateRatio: 0.3,
        isClosed: false,
      },
    ],
    distribution: {
      totalPositiveAssetsCents: 14285000,
      byAssetType: [
        {
          key: "fund",
          label: "Fondos de inversión",
          amountCents: 11854000,
          shareRatio: 0.83,
        },
        {
          key: "cash_accounts",
          label: "Cuentas y efectivo",
          amountCents: 2431000,
          shareRatio: 0.17,
        },
      ],
      byInstitution: [
        {
          key: "MyInvestor",
          label: "MyInvestor",
          amountCents: 11854000,
          shareRatio: 0.83,
        },
        {
          key: "ING",
          label: "ING",
          amountCents: 2431000,
          shareRatio: 0.17,
        },
      ],
    },
    buckets: {
      hasData: true,
      weightedKidHundredths: 382,
      kidCoverageBps: 9895,
      rebalanceRequiredCount: 1,
      ytdYear: 2026,
      ytdReturnBps: 1425,
      ytdGainLossCents: 1850000,
      buckets: [
        {
          bucketKey: "safety_liquidity",
          order: 1,
          label: "Cubo 1: Seguridad y liquidez",
          shortLabel: "Seguridad y liquidez",
          description: "Colchón y liquidez inmediata",
          actualValueCents: 2431000,
          actualBps: 1700,
          targetBps: 1500,
          toleranceBps: 500,
          deviationBps: 200,
          targetValueCents: 2142750,
          suggestedAdjustmentCents: -288250,
          status: "on_target",
          weightedKidHundredths: 0,
          kidCoverageBps: 10000,
          assetsCount: 1,
          assets: [
            {
              assetKind: "account",
              id: ACC_NOMINA_ID,
              name: "Cuenta Nómina",
              institution: "ING",
              assetType: "checking",
              bucketKey: "safety_liquidity",
              kidRiskLevel: 0,
              valueCents: 2431000,
              shareBps: 1700,
              isEstimated: false,
            },
          ],
        },
        {
          bucketKey: "defensive_income",
          order: 2,
          label: "Cubo 2: Renta defensiva y generación de renta",
          shortLabel: "Renta defensiva",
          description: "Renta fija y defensivos",
          actualValueCents: 1999000,
          actualBps: 1400,
          targetBps: 2000,
          toleranceBps: 500,
          deviationBps: -600,
          targetValueCents: 2857000,
          suggestedAdjustmentCents: 858000,
          status: "rebalance_required",
          weightedKidHundredths: 200,
          kidCoverageBps: 10000,
          assetsCount: 0,
          assets: [],
        },
        {
          bucketKey: "liquid_growth",
          order: 3,
          label: "Cubo 3: Crecimiento líquido",
          shortLabel: "Crecimiento líquido",
          description: "Renta variable global",
          actualValueCents: 8571000,
          actualBps: 6000,
          targetBps: 5500,
          toleranceBps: 500,
          deviationBps: 500,
          targetValueCents: 7856750,
          suggestedAdjustmentCents: -714250,
          status: "on_target",
          weightedKidHundredths: 500,
          kidCoverageBps: 10000,
          assetsCount: 1,
          assets: [
            {
              assetKind: "vehicle",
              id: VEH_FUND_ID,
              name: "Vanguard Global Stock",
              institution: "MyInvestor",
              assetType: "fund",
              bucketKey: "liquid_growth",
              kidRiskLevel: 5,
              valueCents: 8571000,
              shareBps: 6000,
              isEstimated: false,
            },
          ],
        },
        {
          bucketKey: "alternatives_illiquid",
          order: 4,
          label: "Cubo 4: Alternativos e ilíquidos",
          shortLabel: "Alternativos e ilíquidos",
          description: "Activos reales",
          actualValueCents: 1134000,
          actualBps: 795,
          targetBps: 1000,
          toleranceBps: 500,
          deviationBps: -205,
          targetValueCents: 1428500,
          suggestedAdjustmentCents: 294500,
          status: "on_target",
          weightedKidHundredths: 400,
          kidCoverageBps: 10000,
          assetsCount: 0,
          assets: [],
        },
      ],
      unassigned: {
        valueCents: 150000,
        shareBps: 105,
        assetsCount: 1,
        assets: [
          {
            assetKind: "account",
            id: ACC_AHORRO_ID,
            name: "Cuenta Remunerada",
            institution: "Trade Republic",
            assetType: "savings",
            bucketKey: null,
            kidRiskLevel: null,
            valueCents: 150000,
            shareBps: 105,
            isEstimated: false,
          },
        ],
      },
    },
    accounts: {
      rows: [
        {
          accountId: ACC_NOMINA_ID,
          name: "Cuenta Nómina",
          institution: "ING",
          type: "checking",
          isArchived: false,
          periodIncomeCents: 4574000,
          periodExpenseCents: 3092000,
          closingBalanceCents: 2281000,
          isClosedAtEnd: true,
        },
        {
          accountId: ACC_AHORRO_ID,
          name: "Cuenta Remunerada",
          institution: "Trade Republic",
          type: "savings",
          isArchived: false,
          periodIncomeCents: 53000,
          periodExpenseCents: 0,
          closingBalanceCents: 150000,
          isClosedAtEnd: false,
        },
      ],
      totals: {
        periodIncomeCents: 4627000,
        periodExpenseCents: 3092000,
        closingBalanceCents: 2431000,
      },
      archivedInPeriodCount: 1,
    },
    vehicles: {
      positions: [
        {
          vehicle: {
            id: VEH_FUND_ID,
            name: "Vanguard Global Stock",
            isinOrTicker: "IE00B03HD191",
            yahooTicker: "0P00000RQC.F",
            type: "fund",
            institution: "MyInvestor",
            initialValueCents: 4450000,
            currentValueCents: 11854000,
            startMonth: "2024-01",
            infoUnits: "100.5",
            infoUnitPriceCents: 11795,
            infoUpdatedAt: "2026-12-27T10:00:00.000Z",
            bucketKey: "liquid_growth",
            kidRiskLevel: 5,
            hasHistory: true,
            archivedAt: null,
            createdAt: "2024-01-01T00:00:00.000Z",
            updatedAt: "2026-12-27T10:00:00.000Z",
          },
          currentValueCents: 11854000,
          netContributedCents: 9922000,
          gainLossCents: 1932000,
          gainLossRatio: 0.1947,
          weightRatio: 1,
          isEstimated: true,
          lastValuationMonth: "2026-11",
        },
      ],
      totals: {
        netContributedCents: 9922000,
        currentValueCents: 11854000,
        gainLossCents: 1932000,
        gainLossRatio: 0.1947,
      },
      liquidatedInPeriod: [
        {
          vehicleId: VEH_LIQ_ID,
          name: "Amundi MSCI Europe SRI",
          liquidationMonth: "2026-05",
          totalReimbursedCents: 1250000,
          registeredNetResultCents: 84000,
        },
      ],
    },
    goals: {
      year: 2026,
      monthsElapsed: 12,
      expectedPaceRatio: 1,
      summary: {
        totalCount: 2,
        onTrackOrCompletedCount: 1,
        attentionNeededCount: 1,
      },
      goals: [
        {
          id: GOAL_1_ID,
          year: 2026,
          name: "Fondo de emergencia (12 m)",
          type: "net_worth_target",
          scope: "global",
          scopeIds: [],
          scopeLabels: ["Patrimonio global"],
          targetCents: 2400000,
          priorAccumulatedCents: 0,
          currentCents: 2400000,
          remainingCents: 0,
          progressRatio: 1,
          expectedPaceRatio: 1,
          projectedYearEndCents: 2400000,
          status: "completed",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-12-27T10:00:00.000Z",
        },
        {
          id: GOAL_2_ID,
          year: 2026,
          name: "Aportación anual indexada",
          type: "annual_savings",
          scope: "global",
          scopeIds: [],
          scopeLabels: ["Global"],
          targetCents: 1200000,
          priorAccumulatedCents: 0,
          currentCents: 900000,
          remainingCents: 300000,
          progressRatio: 0.75,
          expectedPaceRatio: 1,
          projectedYearEndCents: 900000,
          status: "behind",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-12-27T10:00:00.000Z",
        },
      ],
    },
  };
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPrintPage(initialUrl: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route
            path="/reports/executive/print"
            element={<ExecutivePrintPage />}
          />
          <Route path="/reports" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ExecutivePrintPage — vista imprimible A4, bloques opcionales, impresión y estados", () => {
  it("muestra error de validación si los query params son inválidos sin consultar la API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-12&toMonth=2026-01",
    );

    expect(
      screen.getByText(/Parámetros del informe no válidos/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    ).toBeDisabled();
  });

  it("muestra skeleton en Loading y recupera ante Error de API con Reintentar", async () => {
    const user = userEvent.setup();
    const pending: { resolve: ((res: Response) => void) | null } = {
      resolve: null,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            pending.resolve = resolve;
          }),
      )
      .mockResolvedValueOnce(createJsonResponse(buildFullReportDto(true)));
    vi.stubGlobal("fetch", fetchMock);

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12",
    );

    expect(
      screen.getByRole("status", { name: /Cargando vista previa del dossier/i }),
    ).toBeInTheDocument();

    pending.resolve?.(
      createJsonResponse(
        { code: "INTERNAL_ERROR", message: "Fallo al construir el dossier" },
        500,
      ),
    );

    expect(
      await screen.findByText("Fallo al construir el dossier"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByRole("heading", {
        name: /Dossier de situación y evolución patrimonial/i,
      }),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty cuando hasData es false y permite volver a /reports", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(false))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12",
    );

    expect(
      await screen.findByText(/No hay datos patrimoniales en este periodo/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Volver a Informes/i }),
    );
    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/reports",
    );
  });

  it("renderiza el dossier completo, usa terminología no fiscal para liquidaciones y dispara window.print()", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(true))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12&blocks=buckets,accounts_savings,vehicles,goals",
    );

    expect(
      await screen.findByRole("heading", {
        name: /Dossier de situación y evolución patrimonial/i,
      }),
    ).toBeInTheDocument();

    // Cabecera, estimados y KPIs
    expect(screen.getByText("FinTrack")).toBeInTheDocument();
    expect(
      screen.getByText("Incluye mes abierto / estimado"),
    ).toBeInTheDocument();
    expect(screen.getByText("142.850,00 €")).toBeInTheDocument();
    expect(screen.getByText("14.820,00 €")).toBeInTheDocument();

    // Bloques base + 4 bloques opcionales
    expect(screen.getByText(/Distribución al cierre/i)).toBeInTheDocument();
    expect(
      screen.getByText("Cubos patrimoniales y riesgo KID"),
    ).toBeInTheDocument();
    expect(screen.getByText(/KID medio ponderado: 3,82 \/ 7/)).toBeInTheDocument();
    expect(screen.getAllByText(/Sin asignar/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText("Cuentas y evolución del ahorro"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/1 cuenta archivada con actividad/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Resumen de vehículos en cartera"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Estado de objetivos anuales/)).toBeInTheDocument();

    // Nota de vehículo liquidado con terminología no fiscal
    expect(
      screen.getByText(/Amundi MSCI Europe SRI/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/resultado acumulado registrado: \+840,00 €/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/plusvalía realizada/i)).not.toBeInTheDocument();

    // Impresión
    await user.click(
      screen.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    );
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("monta condicionalmente solo los bloques solicitados en el query param blocks", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse(buildFullReportDto(true))),
    );

    renderPrintPage(
      "/reports/executive/print?fromMonth=2026-01&toMonth=2026-12&blocks=buckets,vehicles",
    );

    expect(
      await screen.findByText("Cubos patrimoniales y riesgo KID"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Resumen de vehículos en cartera"),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Cuentas y evolución del ahorro"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Estado de objetivos anuales/),
    ).not.toBeInTheDocument();
  });
});
