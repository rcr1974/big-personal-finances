import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { RetirementAnnualPointDto } from "@/shared/contracts/retirement.contract";
import {
  DEPLETED_EVALUATE_RESPONSE,
  EMPTY_DEFAULTS,
  SAMPLE_DEFAULTS,
  SAMPLE_EVALUATE_WITH_STRESS_RESPONSE,
  SAMPLE_SCENARIO_A,
  SAMPLE_SCENARIO_B,
  SCENARIO_A_ID,
  SCENARIO_B_ID,
} from "@/ui/features/retirement/__tests__/fixtures";
import {
  createJsonResponse,
  createTestQueryClient,
  installResizeObserverStub,
} from "@/ui/features/retirement/__tests__/test-utils";
import { RetirementPrintPage } from "@/ui/features/retirement/print/RetirementPrintPage";
import { PrintRetirementMilestonesTable } from "@/ui/features/retirement/print/PrintRetirementMilestonesTable";
import {
  buildRetirementPrintUrl,
  formatPrintEventCompact,
  formatPrintSwrSummary,
  selectRetirementMilestones,
} from "@/ui/features/retirement/print/retirement-print.helpers";

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

beforeAll(() => {
  installResizeObserverStub();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderRetirementPrintPage(
  initialEntry: string | { readonly pathname: string; readonly state: unknown },
) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/retirement/print" element={<RetirementPrintPage />} />
          <Route path="/retirement" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function makeRangeAnnualSeries(
  startAge: number,
  endAge: number,
  targetRetirementAge: number,
  publicPensionStartAge: number,
  depletionAge: number | null = null,
): RetirementAnnualPointDto[] {
  const points: RetirementAnnualPointDto[] = [];
  for (let age = startAge; age <= endAge; age += 1) {
    const phase =
      age < targetRetirementAge
        ? "accumulation"
        : age < publicPensionStartAge
          ? "bridge"
          : "pension";
    const isDepleted = depletionAge !== null && age >= depletionAge;
    points.push({
      age,
      phase,
      startingCapitalCents: isDepleted ? 0 : 20_000_000,
      annualContributionCents: phase === "accumulation" ? 1_200_000 : 0,
      annualBaseExpenseCents: phase === "accumulation" ? 0 : 2_400_000,
      annualPensionCents: phase === "pension" ? 1_800_000 : 0,
      annualEventsNetCents: 0,
      annualNetWithdrawalCents: phase === "accumulation" ? 0 : 600_000,
      annualGrossWithdrawalCents: phase === "accumulation" ? 0 : 650_000,
      annualEstimatedTaxCents: phase === "accumulation" ? 0 : 50_000,
      annualGrowthCents: isDepleted ? 0 : 700_000,
      endingCapitalCents: isDepleted ? 0 : 20_000_000,
      endingCostBasisCents: isDepleted ? 0 : 12_000_000,
      realWithdrawalRateBps: phase === "accumulation" ? null : 325,
    });
  }
  return points;
}

describe("retirement-print.helpers — utilidades puras A4", () => {
  it("construye URL con query params opcionales de escenario A y B", () => {
    expect(buildRetirementPrintUrl(null, null)).toBe("/retirement/print");
    expect(buildRetirementPrintUrl(SCENARIO_A_ID, null)).toBe(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}`,
    );
    expect(buildRetirementPrintUrl(SCENARIO_A_ID, SCENARIO_B_ID)).toBe(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}&scenarioBId=${SCENARIO_B_ID}`,
    );
    expect(buildRetirementPrintUrl(SCENARIO_A_ID, SCENARIO_A_ID)).toBe(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}`,
    );
  });

  it("formatea eventos puente compactos y resumen SWR", () => {
    expect(
      formatPrintEventCompact({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        name: "Convenio Especial SS",
        kind: "expense",
        frequency: "monthly",
        templateKey: "ss_special_agreement",
        amountCents: 62_000,
        startAge: 58,
        endAge: 65,
        isInflationIndexed: true,
      }),
    ).toBe("-620,00 €/mes · 58–65 · IPC");

    expect(
      formatPrintEventCompact({
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        name: "Prestación desempleo",
        kind: "income",
        frequency: "monthly",
        templateKey: "unemployment",
        amountCents: 115_000,
        startAge: 58,
        endAge: 60,
        isInflationIndexed: false,
      }),
    ).toBe("+1.150,00 €/mes · 58–60 · No indexado");

    expect(formatPrintSwrSummary(460, 210)).toBe("4,6% / 2,1%");
    expect(formatPrintSwrSummary(null, 310)).toBe("3,1%");
    expect(formatPrintSwrSummary(null, null)).toBe("0,0%");
  });

  it("selecciona hitos clave sin duplicados incluyendo puente, pensión, retiro estable, agotamiento y horizonte", () => {
    const series = makeRangeAnnualSeries(45, 92, 58, 65, 84);
    const milestones = selectRetirementMilestones({
      annualSeries: series,
      targetRetirementAge: 58,
      publicPensionStartAge: 65,
      horizonAge: 92,
      depletionAge: 84,
    });

    const ages = milestones.map((item) => item.point.age);
    expect(ages).toEqual([45, 58, 61, 65, 80, 84, 92]);
    expect(milestones.find((m) => m.point.age === 58)?.phaseLabel).toBe(
      "Inicio puente",
    );
    expect(milestones.find((m) => m.point.age === 65)?.phaseLabel).toBe(
      "Con pensión",
    );
    expect(milestones.find((m) => m.point.age === 84)?.phaseLabel).toBe(
      "Agotamiento",
    );
    expect(milestones.find((m) => m.point.age === 92)?.phaseLabel).toBe(
      "Horizonte final",
    );
  });
});

describe("RetirementPrintPage — vista imprimible A4 fuera de AppShell", () => {
  it("muestra skeleton estructurado en estado Loading", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );

    renderRetirementPrintPage(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}`,
    );

    expect(
      screen.getByRole("status", {
        name: /Cargando vista previa del plan de jubilación/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    ).toBeDisabled();
  });

  it("muestra error claro si scenarioAId en URL no existe en SQLite", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(SAMPLE_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({ scenarios: [SAMPLE_SCENARIO_A] });
        }
        return createJsonResponse(SAMPLE_EVALUATE_WITH_STRESS_RESPONSE);
      }),
    );

    renderRetirementPrintPage(
      "/retirement/print?scenarioAId=99999999-9999-4999-8999-999999999999",
    );

    expect(
      await screen.findByText(/Escenario no encontrado/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Volver a Plan de jubilación/i }),
    );
    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/retirement",
    );
  });

  it("muestra Error de API con botón Reintentar y recupera al reintentar", async () => {
    const user = userEvent.setup();
    let evalCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(SAMPLE_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({ scenarios: [SAMPLE_SCENARIO_A] });
        }
        if (url.endsWith("/api/retirement/evaluate")) {
          evalCalls += 1;
          if (evalCalls === 1) {
            return createJsonResponse(
              {
                code: "INTERNAL_ERROR",
                message: "Fallo temporal al calcular la proyección A4",
              },
              500,
            );
          }
          return createJsonResponse({
            ...SAMPLE_EVALUATE_WITH_STRESS_RESPONSE,
            projectionB: null,
            comparisonDelta: null,
          });
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderRetirementPrintPage(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}`,
    );

    expect(
      await screen.findByText("Fallo temporal al calcular la proyección A4"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(
      await screen.findByRole("heading", {
        name: "Plan de jubilación y escenarios puente",
        level: 1,
      }),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty cuando no hay patrimonio ni escenarios guardados", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(EMPTY_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({ scenarios: [] });
        }
        return createJsonResponse(SAMPLE_EVALUATE_WITH_STRESS_RESPONSE);
      }),
    );

    renderRetirementPrintPage("/retirement/print");

    expect(
      await screen.findByText(/No hay datos suficientes para imprimir el plan/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Volver a Plan de jubilación/i }),
    );
    expect(await screen.findByTestId("location-probe")).toHaveTextContent(
      "/retirement",
    );
  });

  it("renderiza la hoja A4 completa con A vs. B, nota fiscal del 19%, estrés Monte Carlo, hitos y dispara window.print()", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const evaluateBodies: Record<string, unknown>[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(SAMPLE_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({
            scenarios: [SAMPLE_SCENARIO_A, SAMPLE_SCENARIO_B],
          });
        }
        if (url.endsWith("/api/retirement/evaluate")) {
          evaluateBodies.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
          return createJsonResponse(SAMPLE_EVALUATE_WITH_STRESS_RESPONSE);
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderRetirementPrintPage(
      `/retirement/print?scenarioAId=${SCENARIO_A_ID}&scenarioBId=${SCENARIO_B_ID}`,
    );

    expect(
      await screen.findByRole("heading", {
        name: "Plan de jubilación y escenarios puente",
        level: 1,
      }),
    ).toBeInTheDocument();

    // Verifica que se solicita estrés determinista y ambos escenarios A y B
    await waitFor(() => expect(evaluateBodies.length).toBeGreaterThanOrEqual(1));
    expect(evaluateBodies[0]?.includeStressTest).toBe(true);
    expect(evaluateBodies[0]?.scenarioB).not.toBeNull();

    // Cabecera FinTrack, badge comparativo y banner metodológico del 19%
    expect(screen.getByText("FinTrack")).toBeInTheDocument();
    expect(screen.getByText("Escenario A vs. B")).toBeInTheDocument();
    expect(
      screen.getByText(
        /retención estimada del 19% sobre la fracción de plusvalía acumulada/i,
      ),
    ).toBeInTheDocument();

    // Diagnóstico en 3 frases y 4 KPIs (incl. supervivencia estrés y P50)
    expect(
      screen.getByText(/Tu plan cubre hasta los 92 años/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Capital al retiro (58 años)")).toBeInTheDocument();
    expect(screen.getByText("Remanente a los 92 años")).toBeInTheDocument();
    expect(screen.getByText("Pico SWR puente / pensión")).toBeInTheDocument();
    expect(screen.getByText("4,6% / 2,1%")).toBeInTheDocument();
    expect(screen.getByText("Supervivencia estrés (P50)")).toBeInTheDocument();
    expect(screen.getByText(/62% \(38\.400,00 €\)/)).toBeInTheDocument();

    // Grid de supuestos y eventos puente
    expect(
      screen.getByText("Supuestos del escenario principal (A)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Eventos puente configurados")).toBeInTheDocument();
    expect(screen.getByText("Convenio Especial SS")).toBeInTheDocument();
    expect(screen.getByText("Prestación por desempleo")).toBeInTheDocument();
    expect(screen.getByText("19% s/ plusvalía")).toBeInTheDocument();

    // Gráfica estática y tabla de hitos por edad
    expect(
      screen.getByText(/Trayectoria patrimonial real \(45–92 años\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Hitos proyectados por edad" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Horizonte final")).toBeInTheDocument();

    // Pie editorial
    expect(
      screen.getByText(/No constituye asesoramiento financiero ni cálculo fiscal oficial FIFO/i),
    ).toBeInTheDocument();

    // Botón imprimir
    const printBtn = screen.getByRole("button", {
      name: /Imprimir \/ Guardar como PDF/i,
    });
    expect(printBtn).toBeEnabled();
    await user.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("acepta borrador vía location.state y renderiza las 3 palancas si el escenario agota capital", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/retirement/evaluate")) {
          return createJsonResponse(DEPLETED_EVALUATE_RESPONSE);
        }
        return createJsonResponse({}, 404);
      }),
    );

    const { id: _id, createdAt: _c, updatedAt: _u, ...paramsA } =
      SAMPLE_SCENARIO_A;

    renderRetirementPrintPage({
      pathname: "/retirement/print",
      state: {
        scenarioA: paramsA,
        scenarioAName: "Borrador ajustado",
        scenarioB: null,
        scenarioBName: null,
      },
    });

    expect(
      await screen.findByText(/Tu capital estimado se agotaría a los 84 años/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Palancas orientativas para cubrir hasta los 92 años/i),
    ).toBeInTheDocument();
    expect(screen.getByText("+250,00 €/mes")).toBeInTheDocument();
    expect(screen.getByText("-185,00 €/mes")).toBeInTheDocument();
    expect(screen.getByText("+2 años")).toBeInTheDocument();
  });

  it("muestra únicamente campos precalculados del DTO en PrintRetirementMilestonesTable sin sumar ni restar importes en React", () => {
    const series: RetirementAnnualPointDto[] = [
      {
        age: 45,
        phase: "accumulation",
        startingCapitalCents: 10_000_000,
        annualContributionCents: 1_200_000,
        annualBaseExpenseCents: 0,
        annualPensionCents: 0,
        annualEventsNetCents: 250_000,
        annualNetWithdrawalCents: 0,
        annualGrossWithdrawalCents: 0,
        annualEstimatedTaxCents: 0,
        annualGrowthCents: 380_000,
        endingCapitalCents: 11_830_000,
        endingCostBasisCents: 11_450_000,
        realWithdrawalRateBps: null,
      },
      {
        age: 65,
        phase: "pension",
        startingCapitalCents: 25_000_000,
        annualContributionCents: 0,
        annualBaseExpenseCents: 1_800_000,
        annualPensionCents: 2_000_000,
        annualEventsNetCents: -100_000,
        annualNetWithdrawalCents: 0,
        annualGrossWithdrawalCents: 0,
        annualEstimatedTaxCents: 0,
        annualGrowthCents: 750_000,
        endingCapitalCents: 25_850_000,
        endingCostBasisCents: 15_000_000,
        realWithdrawalRateBps: 0,
      },
    ];
    const { id: _id, createdAt: _c, updatedAt: _u, ...paramsA } =
      SAMPLE_SCENARIO_A;

    render(
      <PrintRetirementMilestonesTable
        scenarioA={{ ...paramsA, currentAge: 45, targetRetirementAge: 65, publicPensionStartAge: 65, horizonAge: 65 }}
        projectionA={{
          ...SAMPLE_EVALUATE_WITH_STRESS_RESPONSE.projectionA,
          annualSeries: series,
          depletionAge: null,
        }}
      />,
    );

    expect(screen.getByText("+12.000,00 €")).toBeInTheDocument();
    expect(screen.getByText("Eventos: +2.500,00 €")).toBeInTheDocument();
    expect(screen.queryByText("+14.500,00 €")).not.toBeInTheDocument();

    expect(screen.getByText("+20.000,00 €")).toBeInTheDocument();
    expect(screen.getByText("Eventos: -1.000,00 €")).toBeInTheDocument();
    expect(screen.queryByText("+1.000,00 €")).not.toBeInTheDocument();
  });
});
