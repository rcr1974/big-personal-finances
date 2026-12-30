import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  SAMPLE_DEFAULTS,
  SAMPLE_EVALUATE_RESPONSE,
  SAMPLE_EVALUATE_WITH_STRESS_RESPONSE,
  SAMPLE_PENSION_CONVERSION_RESPONSE,
  SAMPLE_SCENARIO_A,
  SAMPLE_STRESS_RESULT,
} from "@/ui/features/retirement/__tests__/fixtures";
import {
  createJsonResponse,
  installResizeObserverStub,
  renderRetirementPage,
} from "@/ui/features/retirement/__tests__/test-utils";
import { AnnualTrajectoryAccordion } from "@/ui/features/retirement/stress/AnnualTrajectoryAccordion";
import { StressTestAccordion } from "@/ui/features/retirement/stress/StressTestAccordion";

beforeAll(() => {
  installResizeObserverStub();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("StressTestAccordion y RetirementStressFanChart", () => {
  it("dispara ejecución bajo demanda al desplegar, muestra 3 mini-KPIs, Gráfica 19, nota fiscal y Recalcular estrés", async () => {
    const user = userEvent.setup();
    const onRequestStress = vi.fn();
    const onRecalculate = vi.fn();

    const { rerender } = render(
      <StressTestAccordion
        stressTest={null}
        stressStatus={null}
        withdrawalTaxRateBps={1900}
        horizonAge={92}
        targetRetirementAge={58}
        publicPensionStartAge={65}
        isLoading={false}
        isRefreshing={false}
        error={null}
        onRequestStress={onRequestStress}
        onRecalculate={onRecalculate}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /Prueba de estrés Monte Carlo/i,
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(onRequestStress).not.toHaveBeenCalled();

    // Al abrir por primera vez solicita cálculo bajo demanda
    await user.click(trigger);
    expect(onRequestStress).toHaveBeenCalledTimes(1);

    // Simular respuesta cargada del backend
    rerender(
      <StressTestAccordion
        stressTest={SAMPLE_STRESS_RESULT}
        stressStatus="moderate"
        withdrawalTaxRateBps={1900}
        horizonAge={92}
        targetRetirementAge={58}
        publicPensionStartAge={65}
        isLoading={false}
        isRefreshing={false}
        error={null}
        onRequestStress={onRequestStress}
        onRecalculate={onRecalculate}
      />,
    );

    expect(
      screen.getByText(/1\.500 simulaciones · Semilla fija · Volatilidad cubos 9,8%/i),
    ).toBeInTheDocument();

    // 3 mini-KPIs
    expect(
      screen.getByText("Probabilidad de supervivencia (92 años)"),
    ).toBeInTheDocument();
    expect(screen.getByText("62,4%")).toBeInTheDocument();
    expect(screen.getByText("Moderada")).toBeInTheDocument();
    expect(screen.getByText("Capital mediano (P50)")).toBeInTheDocument();
    expect(screen.getByText("38.400,00 €")).toBeInTheDocument();
    expect(screen.getByText("Escenario adverso (P10)")).toBeInTheDocument();
    expect(screen.getByText("Agotado a los 79 años")).toBeInTheDocument();

    // Leyenda Gráfica 19 y nota fiscal al pie
    expect(screen.getByText("Mediana (P50)")).toBeInTheDocument();
    expect(screen.getByText("Banda P25–P75")).toBeInTheDocument();
    expect(screen.getByText("Banda P10–P90")).toBeInTheDocument();
    expect(
      screen.getByText(
        /retención estimada del 19% sobre plusvalías en cada rescate/i,
      ),
    ).toBeInTheDocument();

    // Botón Recalcular estrés
    await user.click(screen.getByRole("button", { name: /Recalcular estrés/i }));
    expect(onRecalculate).toHaveBeenCalledTimes(1);
  });

  it("muestra estado de error de API con botón Reintentar", async () => {
    const user = userEvent.setup();
    const onRecalculate = vi.fn();

    render(
      <StressTestAccordion
        stressTest={null}
        stressStatus={null}
        withdrawalTaxRateBps={1900}
        horizonAge={92}
        targetRetirementAge={58}
        publicPensionStartAge={65}
        isLoading={false}
        isRefreshing={false}
        error="Fallo al ejecutar simulación Monte Carlo"
        onRequestStress={vi.fn()}
        onRecalculate={onRecalculate}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Prueba de estrés Monte Carlo/i }),
    );
    expect(
      screen.getByText("Fallo al ejecutar simulación Monte Carlo"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(onRecalculate).toHaveBeenCalledTimes(1);
  });
});

describe("AnnualTrajectoryAccordion", () => {
  it("despliega la tabla de evolución año a año con columnas tabular-nums", async () => {
    const user = userEvent.setup();
    render(
      <AnnualTrajectoryAccordion
        currentAge={45}
        horizonAge={92}
        annualSeries={SAMPLE_EVALUATE_RESPONSE.projectionA.annualSeries}
        isLoading={false}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /Tabla de evolución año a año \(45–92 años\)/i,
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);

    expect(screen.getByText("Capital inicial")).toBeInTheDocument();
    expect(screen.getByText("Impuesto est.")).toBeInTheDocument();
    expect(screen.getByText("SWR real")).toBeInTheDocument();
    expect(screen.getByText("Acumulación")).toBeInTheDocument();
    expect(screen.getByText("Años puente")).toBeInTheDocument();
    expect(screen.getByText("4,6%")).toBeInTheDocument();
    expect(screen.getByText("148.200,00 €")).toBeInTheDocument();
  });
});

describe("Integración S74 en RetirementPage", () => {
  it("no solicita estrés en carga inicial, lo dispara al abrir StressTestAccordion y conecta el Drawer de ayuda", async () => {
    const user = userEvent.setup();
    const evaluateBodies: Record<string, unknown>[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(SAMPLE_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({ scenarios: [SAMPLE_SCENARIO_A] });
        }
        if (url.endsWith("/api/retirement/convert-pension")) {
          return createJsonResponse(SAMPLE_PENSION_CONVERSION_RESPONSE);
        }
        if (url.endsWith("/api/retirement/evaluate")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as Record<
            string,
            unknown
          >;
          evaluateBodies.push(body);
          if (body.includeStressTest === true) {
            return createJsonResponse(SAMPLE_EVALUATE_WITH_STRESS_RESPONSE);
          }
          return createJsonResponse({
            ...SAMPLE_EVALUATE_RESPONSE,
            projectionB: null,
            comparisonDelta: null,
          });
        }
        return createJsonResponse({ code: "NOT_FOUND", message: "No encontrado" }, 404);
      }),
    );

    renderRetirementPage();
    await screen.findByText("Diagnóstico del plan");

    // Carga inicial: includeStressTest debe ser false
    expect(evaluateBodies[0]?.includeStressTest).toBe(false);

    // Abrir StressTestAccordion -> dispara includeStressTest: true
    await user.click(
      screen.getByRole("button", { name: /Prueba de estrés Monte Carlo/i }),
    );
    expect(await screen.findByText("62,4%")).toBeInTheDocument();
    expect(
      evaluateBodies.some((body) => body.includeStressTest === true),
    ).toBe(true);

    // Abrir drawer de ayuda desde enlace del conversor y aplicar al escenario
    await user.click(
      screen.getByRole("button", { name: /Convertir desde 14 pagas brutas/i }),
    );
    expect(await screen.findByText("1.956,50 €/mes")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Aplicar al escenario/i }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Pensión pública neta (12 pagas)")).toHaveValue(
        "1.956,50",
      );
    });
  });
});
