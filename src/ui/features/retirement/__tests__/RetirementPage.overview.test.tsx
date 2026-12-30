import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEPLETED_EVALUATE_RESPONSE,
  EMPTY_DEFAULTS,
  SAMPLE_DEFAULTS,
  SAMPLE_EVALUATE_RESPONSE,
  SAMPLE_SCENARIO_A,
  SAMPLE_SCENARIO_B,
  SCENARIO_A_ID,
  SCENARIO_NEW_ID,
} from "@/ui/features/retirement/__tests__/fixtures";
import {
  createJsonResponse,
  renderRetirementPage,
} from "@/ui/features/retirement/__tests__/test-utils";
import { MarketProfileSelector } from "@/ui/features/retirement/MarketProfileSelector";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubStandardRetirementApi(options?: {
  defaults?: typeof SAMPLE_DEFAULTS;
  scenarios?: (typeof SAMPLE_SCENARIO_A)[];
  evaluateResponse?: typeof SAMPLE_EVALUATE_RESPONSE;
  onEvaluate?: (body: Record<string, unknown>) => void;
  onCreate?: (body: Record<string, unknown>) => void;
  onPatch?: (url: string, body: Record<string, unknown>) => void;
  onDelete?: (url: string) => void;
}) {
  const scenarios = options?.scenarios
    ? [...options.scenarios]
    : [SAMPLE_SCENARIO_A, SAMPLE_SCENARIO_B];
  const defaults = options?.defaults ?? SAMPLE_DEFAULTS;
  const evaluateResponse = options?.evaluateResponse ?? SAMPLE_EVALUATE_RESPONSE;

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.endsWith("/api/retirement/defaults")) {
        return createJsonResponse(defaults);
      }
      if (url.endsWith("/api/retirement/scenarios") && method === "GET") {
        return createJsonResponse({ scenarios });
      }
      if (url.endsWith("/api/retirement/scenarios") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        options?.onCreate?.(body);
        const created = {
          ...SAMPLE_SCENARIO_A,
          ...body,
          id: SCENARIO_NEW_ID,
          createdAt: "2026-12-12T10:00:00.000Z",
          updatedAt: "2026-12-12T10:00:00.000Z",
        };
        scenarios.push(created);
        return createJsonResponse(created, 201);
      }
      if (url.includes("/api/retirement/scenarios/") && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        options?.onPatch?.(url, body);
        const updated = {
          ...SAMPLE_SCENARIO_A,
          ...body,
          updatedAt: "2026-12-12T12:00:00.000Z",
        };
        return createJsonResponse(updated, 200);
      }
      if (url.includes("/api/retirement/scenarios/") && method === "DELETE") {
        options?.onDelete?.(url);
        const id = url.split("/").pop();
        const idx = scenarios.findIndex((item) => item.id === id);
        if (idx >= 0) {
          scenarios.splice(idx, 1);
        }
        return createJsonResponse(null, 204);
      }
      if (url.endsWith("/api/retirement/evaluate") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        options?.onEvaluate?.(body);
        if (body.scenarioB === null || body.scenarioB === undefined) {
          return createJsonResponse({
            ...evaluateResponse,
            projectionB: null,
            comparisonDelta: null,
          });
        }
        return createJsonResponse(evaluateResponse);
      }
      return createJsonResponse({ code: "NOT_FOUND", message: "No encontrado" }, 404);
    },
  );

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("RetirementPage — Vista principal y 4 estados obligatorios", () => {
  it("muestra estado Loading estructurado mientras cargan los datos iniciales", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );

    renderRetirementPage();

    expect(
      screen.getByRole("heading", { name: "Plan de jubilación", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  });

  it("muestra estado Empty con CTA accionable cuando no hay patrimonio ni historial ni escenarios", async () => {
    const user = userEvent.setup();
    stubStandardRetirementApi({
      defaults: EMPTY_DEFAULTS,
      scenarios: [],
    });

    renderRetirementPage();

    expect(
      await screen.findByText(/Aún no hay patrimonio ni meses cerrados/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Empezar simulación manual/i }),
    );

    expect(await screen.findByText("Parámetros del plan")).toBeInTheDocument();
  });

  it("muestra estado de Error de API con mensaje exacto del servidor y botón Reintentar", async () => {
    const user = userEvent.setup();
    let failFirst = true;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.endsWith("/api/retirement/defaults") && failFirst) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Base de datos temporalmente bloqueada",
            },
            500,
          );
        }
        if (url.endsWith("/api/retirement/defaults")) {
          return createJsonResponse(SAMPLE_DEFAULTS);
        }
        if (url.endsWith("/api/retirement/scenarios")) {
          return createJsonResponse({ scenarios: [SAMPLE_SCENARIO_A] });
        }
        return createJsonResponse(SAMPLE_EVALUATE_RESPONSE);
      }),
    );

    renderRetirementPage();

    expect(
      await screen.findByText("Base de datos temporalmente bloqueada"),
    ).toBeInTheDocument();

    failFirst = false;
    await user.click(screen.getByRole("button", { name: /Reintentar/i }));

    expect(await screen.findByText("Diagnóstico del plan")).toBeInTheDocument();
  });

  it("renderiza Capas 1-2, pill fiscal del 19%, diagnóstico en 3 frases, 4 KPIs con delta vs. B y Gráfica 18", async () => {
    stubStandardRetirementApi();

    renderRetirementPage();

    // Cabecera y botones
    expect(
      await screen.findByRole("heading", { name: "Plan de jubilación", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /¿De dónde saco estos datos\?/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Imprimir \/ PDF/i }),
    ).toBeInTheDocument();

    // Capa 1: Datos precargados
    expect(
      await screen.findByText("Datos precargados de tu patrimonio"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Datos reales · Dic 26 · Media 12m cerrados/i),
    ).toBeInTheDocument();
    expect(screen.getByText("185.400,00 €")).toBeInTheDocument();
    expect(screen.getByText("36.000,00 €")).toBeInTheDocument();

    // Capa 2: 5 controles siempre visibles + presets de cubos
    expect(screen.getByText("Parámetros del plan")).toBeInTheDocument();
    expect(screen.getByLabelText("Edad actual")).toHaveValue(45);
    expect(screen.getByLabelText("Edad objetivo de retiro")).toHaveValue(58);
    expect(
      screen.getByRole("button", { name: /Prudente · 2,4%/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Base · 3,8%/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Optimista · 5,1%/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Convertir desde 14 pagas brutas/i }),
    ).toBeInTheDocument();

    // Diagnóstico + pill fiscal siempre visible
    expect(
      await screen.findByText(
        "Neto · Retención aplicada: 19% s/ plusvalía estimada",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tu plan cubre hasta los 92 años con un remanente estimado de 148\.200,00 €/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tu Cubo 1 \(36\.000,00 €\) cubre 16,4 meses/i),
    ).toBeInTheDocument();

    // 4 KPIs + delta vs. B + subtítulo fiscal
    expect(screen.getByText("Capital al retiro (58 años)")).toBeInTheDocument();
    expect(screen.getByText("Remanente a los 92 años")).toBeInTheDocument();
    expect(screen.getByText("Pico tasa retirada (SWR)")).toBeInTheDocument();
    expect(screen.getByText("Colchón Cubo 1 puente")).toBeInTheDocument();
    expect(screen.getByText("+42.600,00 € vs. B")).toBeInTheDocument();
    expect(screen.getByText("Neto tras 19% s/ plusvalía")).toBeInTheDocument();

    // Gráfica 18
    expect(
      screen.getByText("Trayectoria patrimonial real (A vs. B)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Incluye retención estimada del 19% sobre plusvalías en rescates/i),
    ).toBeInTheDocument();
  });

  it("muestra el sub-panel de 3 palancas cuando el diagnóstico indica agotamiento (status === depleted)", async () => {
    stubStandardRetirementApi({
      scenarios: [SAMPLE_SCENARIO_A],
      evaluateResponse: DEPLETED_EVALUATE_RESPONSE,
    });

    renderRetirementPage();

    expect(await screen.findByText("Capital insuficiente")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Palancas orientativas para cubrir hasta los 92 años \(elige una\):/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Aportar más")).toBeInTheDocument();
    expect(screen.getByText("+250,00 €/mes")).toBeInTheDocument();
    expect(screen.getByText("Reducir gasto en retiro")).toBeInTheDocument();
    expect(screen.getByText("-185,00 €/mes")).toBeInTheDocument();
    expect(screen.getByText("Retrasar retiro")).toBeInTheDocument();
    expect(screen.getByText("+2 años")).toBeInTheDocument();
  });

  it("soporta crear, guardar, eliminar escenarios, toggle Comparar con B, Recargar y validación Zod inline", async () => {
    const user = userEvent.setup();
    const evaluateBodies: Record<string, unknown>[] = [];
    const createdBodies: Record<string, unknown>[] = [];
    const patchedUrls: string[] = [];
    const deletedUrls: string[] = [];

    const fetchMock = stubStandardRetirementApi({
      onEvaluate: (body) => evaluateBodies.push(body),
      onCreate: (body) => createdBodies.push(body),
      onPatch: (url) => patchedUrls.push(url),
      onDelete: (url) => deletedUrls.push(url),
    });

    renderRetirementPage();
    await screen.findByText("Diagnóstico del plan");

    // 1. Toggle Comparar con escenario B -> desactivar envía scenarioB: null
    const compareSwitch = screen.getByRole("switch", {
      name: /Comparar con escenario B/i,
    });
    expect(compareSwitch).toHaveAttribute("data-state", "checked");
    await user.click(compareSwitch);

    await waitFor(() => {
      const lastBody = evaluateBodies[evaluateBodies.length - 1];
      expect(lastBody?.scenarioB).toBeNull();
    });

    // 2. Validación Zod inline cuando edad retiro < edad actual
    const targetAgeInput = screen.getByLabelText("Edad objetivo de retiro");
    await user.clear(targetAgeInput);
    await user.type(targetAgeInput, "40");

    expect(
      await screen.findByText(
        /La edad de retiro debe ser igual o superior a la edad actual/i,
      ),
    ).toBeInTheDocument();
    expect(targetAgeInput).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("button", { name: /Duplicar escenario/i }),
    ).toBeDisabled();

    // Restaurar edad válida (60) -> habilita Guardar -> PATCH
    await user.clear(targetAgeInput);
    await user.type(targetAgeInput, "60");
    await waitFor(() => {
      expect(targetAgeInput).not.toHaveAttribute("aria-invalid", "true");
    });

    const saveButton = screen.getByRole("button", { name: /^Guardar$/i });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() => {
      expect(patchedUrls.some((u) => u.includes(SCENARIO_A_ID))).toBe(true);
    });

    // 3. Crear nuevo escenario vía diálogo con validación Zod
    await user.click(screen.getByRole("button", { name: /\+ Nuevo/i }));
    const nameInput = await screen.findByLabelText("Nombre del escenario");
    await user.click(screen.getByRole("button", { name: /Crear escenario/i }));
    expect(
      await screen.findByText(/El nombre del escenario es obligatorio/i),
    ).toBeInTheDocument();

    await user.type(nameInput, "Retiro prudente 62");
    await user.click(screen.getByRole("button", { name: /Crear escenario/i }));

    await waitFor(() => {
      expect(createdBodies.length).toBe(1);
      expect(createdBodies[0]?.name).toBe("Retiro prudente 62");
    });

    // 4. Recargar Capa 1 vuelve a consultar /api/retirement/defaults
    const callsBeforeReload = fetchMock.mock.calls.filter((call) =>
      String(call[0]).endsWith("/api/retirement/defaults"),
    ).length;
    await user.click(screen.getByRole("button", { name: /Recargar/i }));
    await waitFor(() => {
      const callsAfterReload = fetchMock.mock.calls.filter((call) =>
        String(call[0]).endsWith("/api/retirement/defaults"),
      ).length;
      expect(callsAfterReload).toBeGreaterThan(callsBeforeReload);
    });

    // 5. Eliminar escenario actual mediante ConfirmDialog
    await user.click(
      screen.getByRole("button", { name: /Eliminar escenario/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /^Eliminar$/i }),
    );

    await waitFor(() => {
      expect(deletedUrls.length).toBe(1);
    });
  });

  it("al pulsar Guardar con borrador sin guardar persiste los valores editados de draftA y no los de suggestedScenario", async () => {
    const user = userEvent.setup();
    const createdBodies: Record<string, unknown>[] = [];
    stubStandardRetirementApi({
      scenarios: [],
      onCreate: (body) => createdBodies.push(body),
    });

    renderRetirementPage();
    await screen.findByText("Diagnóstico del plan");

    const targetAgeInput = screen.getByLabelText("Edad objetivo de retiro");
    await user.clear(targetAgeInput);
    await user.type(targetAgeInput, "62");

    await user.click(screen.getByRole("button", { name: /^Guardar$/i }));

    const nameInput = await screen.findByLabelText("Nombre del escenario");
    await user.type(nameInput, "Mi borrador editado");
    await user.click(
      screen.getByRole("button", { name: /Guardar escenario/i }),
    );

    await waitFor(() => {
      expect(createdBodies).toHaveLength(1);
    });
    expect(createdBodies[0]?.name).toBe("Mi borrador editado");
    expect(createdBodies[0]?.targetRetirementAge).toBe(62);
  });

  it("sincroniza el input de rentabilidad manual en MarketProfileSelector al cambiar a escenarios con customRealReturnBps distinto", () => {
    const noop = vi.fn();
    const { rerender } = render(
      <MarketProfileSelector
        presets={SAMPLE_DEFAULTS.presets}
        defaultReturnSource="buckets_weighted"
        marketProfile="base"
        customRealReturnBps={null}
        onSelectPreset={noop}
        onEnableCustom={noop}
        onChangeCustomBps={noop}
      />,
    );

    rerender(
      <MarketProfileSelector
        presets={SAMPLE_DEFAULTS.presets}
        defaultReturnSource="buckets_weighted"
        marketProfile="custom"
        customRealReturnBps={275}
        onSelectPreset={noop}
        onEnableCustom={noop}
        onChangeCustomBps={noop}
      />,
    );

    const manualInput = screen.getByLabelText(
      /Rentabilidad real anual manual/i,
    );
    expect(manualInput).toHaveValue("2,75");

    rerender(
      <MarketProfileSelector
        presets={SAMPLE_DEFAULTS.presets}
        defaultReturnSource="buckets_weighted"
        marketProfile="custom"
        customRealReturnBps={450}
        onSelectPreset={noop}
        onEnableCustom={noop}
        onChangeCustomBps={noop}
      />,
    );

    expect(manualInput).toHaveValue("4,50");
  });
});
