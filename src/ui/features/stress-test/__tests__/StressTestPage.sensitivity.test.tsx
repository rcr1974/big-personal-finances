import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StressTestPage } from "@/ui/features/stress-test/StressTestPage";
import { SAMPLE_STRESS_TEST_RESPONSE } from "@/ui/features/stress-test/__tests__/fixtures";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderStressTestPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/stress-test"]}>
        <StressTestPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("StressTestPage — Pestaña Sensibilidad a caídas", () => {
  it("renderiza cabecera, enlace a /analysis, aviso metodológico, 4 KPIs, gráficas y desglose vehículo a vehículo con pie de efectivo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(SAMPLE_STRESS_TEST_RESPONSE)),
    );

    renderStressTestPage();

    expect(
      await screen.findByRole("heading", {
        name: "Test de estrés histórico",
        level: 1,
      }),
    ).toBeInTheDocument();

    const analysisLink = screen.getByRole("link", {
      name: /Completar históricos en Análisis/i,
    });
    expect(analysisLink).toHaveAttribute("href", "/analysis");

    expect(
      screen.getByText(/Simulación orientativa basada en comportamiento histórico/i),
    ).toBeInTheDocument();

    // 4 KPIs
    expect(await screen.findByText("Patrimonio analizado")).toBeInTheDocument();
    expect(screen.getByText("Pérdida temporal estimada")).toBeInTheDocument();
    expect(screen.getByText("Patrimonio en escenario")).toBeInTheDocument();
    expect(screen.getByText("Colchón de liquidez")).toBeInTheDocument();
    expect(screen.getByText("130.770,00 €")).toBeInTheDocument();
    expect(screen.getByText("12,8 meses")).toBeInTheDocument();

    // 2 tarjetas gráficas
    expect(screen.getByText("Impacto por cubo patrimonial")).toBeInTheDocument();
    expect(
      screen.getByText("Concentración de riesgo por vehículo"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Los 2 primeros vehículos explican el 78,9%/),
    ).toBeInTheDocument();

    // Tabla protagonista vehículo a vehículo
    expect(
      screen.getByText(
        "Desglose vehículo a vehículo — Sensibilidad frente a MSCI World EUR",
      ),
    ).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(
      within(table).getByText("Vanguard Global Stock Index EUR"),
    ).toBeInTheDocument();
    expect(within(table).getByText("ETF Nasdaq 100 EUR")).toBeInTheDocument();
    expect(within(table).getByText("Fondo Mixto Dinámico")).toBeInTheDocument();
    expect(
      within(table).getByText("Plan de Pensiones Global"),
    ).toBeInTheDocument();
    expect(within(table).getByText("ETC Oro Físico EUR")).toBeInTheDocument();

    // Badges de origen, motivo de degradación y métricas
    expect(within(table).getByText("Proxy · Mixto 60/40")).toBeInTheDocument();
    expect(
      within(table).getByText("R² 14% < 30% · usa proxy"),
    ).toBeInTheDocument();
    expect(
      within(table).getByText("102% · R² 91% · 60m (21 baj.)"),
    ).toBeInTheDocument();
    expect(within(table).getByText("85% · Estimación fija")).toBeInTheDocument();

    // Pie resumen de cuentas y efectivo
    expect(
      screen.getByText(/Cuentas y efectivo \(0,0% caída\): 30\.000,00 €/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Total patrimonio analizado: 130\.770,00 €/),
    ).toBeInTheDocument();
  });

  it("permite cambiar entre presets -10%/-20%/-30%, introducir caída personalizada -25% y valida rangos inválidos", async () => {
    const user = userEvent.setup();
    const requestBodies: unknown[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed: unknown =
          typeof init?.body === "string" ? JSON.parse(init.body) : {};
        requestBodies.push(parsed);
        const shockBps =
          typeof (parsed as { shockBps?: unknown }).shockBps === "number"
            ? (parsed as { shockBps: number }).shockBps
            : -2000;
        return createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          sensitivity: {
            ...SAMPLE_STRESS_TEST_RESPONSE.sensitivity,
            shockBps,
          },
        });
      }),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");

    await user.click(screen.getByRole("button", { name: "-30%" }));
    await waitFor(() => {
      expect(requestBodies).toContainEqual({ shockBps: -3000 });
    });

    const customShockInput = screen.getByLabelText(
      /Caída personalizada de MSCI World/i,
    );
    await user.clear(customShockInput);
    await user.type(customShockInput, "-25");

    await waitFor(() => {
      expect(requestBodies).toContainEqual({ shockBps: -2500 });
    });

    // Valor fuera de rango muestra error Zod inline y aria-invalid
    await user.clear(customShockInput);
    await user.type(customShockInput, "-95");

    expect(
      await screen.findByText(/La caída simulada debe estar entre -1% y -90%/i),
    ).toBeInTheDocument();
    expect(customShockInput).toHaveAttribute("aria-invalid", "true");
  });

  it("permite editar el gasto mensual de referencia del colchón y restablecerlo", async () => {
    const user = userEvent.setup();
    const requestBodies: unknown[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed: unknown =
          typeof init?.body === "string" ? JSON.parse(init.body) : {};
        requestBodies.push(parsed);
        const customExpense = (parsed as { customMonthlyExpenseCents?: number })
          .customMonthlyExpenseCents;
        return createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          runway: {
            ...SAMPLE_STRESS_TEST_RESPONSE.runway,
            effectiveMonthlyExpenseCents: customExpense ?? 235_000,
            isCustomMonthlyExpense: customExpense !== undefined,
            runwayMonthsTenths: customExpense === 300_000 ? 100 : 128,
          },
        });
      }),
    );

    renderStressTestPage();
    await screen.findByText("12,8 meses");

    const expenseInput = screen.getByLabelText(
      /Gasto mensual de referencia/i,
    );
    await user.click(expenseInput);
    await user.clear(expenseInput);
    await user.type(expenseInput, "3000");

    await waitFor(() => {
      expect(requestBodies).toContainEqual({
        shockBps: -2000,
        customMonthlyExpenseCents: 300_000,
      });
    });
    expect(await screen.findByText("10,0 meses")).toBeInTheDocument();

    const resetButton = screen.getByRole("button", { name: /Restablecer/i });
    await user.click(resetButton);

    expect(await screen.findByText("12,8 meses")).toBeInTheDocument();
  });

  it("filtra la tabla vehículo a vehículo por cubo y permite limpiar filtros cuando no hay coincidencias", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(SAMPLE_STRESS_TEST_RESPONSE)),
    );

    renderStressTestPage();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(6); // 1 header + 5 vehículos

    await user.click(screen.getByRole("button", { name: "Defensiva" }));
    expect(within(table).getByText("Fondo Mixto Dinámico")).toBeInTheDocument();
    expect(
      within(table).queryByText("Vanguard Global Stock Index EUR"),
    ).not.toBeInTheDocument();

    // Cubo sin vehículos -> mensaje vacío con botón Limpiar filtros
    await user.click(screen.getByRole("button", { name: "Seguridad" }));
    expect(
      screen.getByText(/Ningún vehículo coincide con los filtros/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(
      within(table).getByText("Vanguard Global Stock Index EUR"),
    ).toBeInTheDocument();
  });

  it("muestra estado Loading con skeletons mientras se resuelve la evaluación inicial", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );

    renderStressTestPage();

    expect(screen.getAllByLabelText("Cargando indicador").length).toBe(4);
    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
  });

  it("muestra estado Empty cuando hasData es false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          hasData: false,
          sensitivity: {
            ...SAMPLE_STRESS_TEST_RESPONSE.sensitivity,
            analyzedPortfolioCents: 0,
            estimatedImpactCents: 0,
            estimatedDrawdownBps: 0,
            postStressPortfolioCents: 0,
            topTwoLossShareBps: 0,
            cashAccountsTotalCents: 0,
            buckets: [],
            vehicles: [],
          },
        }),
      ),
    );

    renderStressTestPage();

    expect(
      await screen.findByText(/Aún no tienes patrimonio activo para simular/i),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con botón Reintentar cuando falla la API y se recupera al reintentar", async () => {
    const user = userEvent.setup();
    let calls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Error temporal al evaluar el test de estrés",
            },
            500,
          );
        }
        return createJsonResponse(SAMPLE_STRESS_TEST_RESPONSE);
      }),
    );

    renderStressTestPage();

    expect(
      await screen.findByText("Error temporal al evaluar el test de estrés"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Patrimonio analizado"),
    ).toBeInTheDocument();
  });
});
