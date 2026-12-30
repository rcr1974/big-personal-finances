import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  CashFlowEventDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { SAMPLE_SCENARIO_A } from "@/ui/features/retirement/__tests__/fixtures";
import { installResizeObserverStub } from "@/ui/features/retirement/__tests__/test-utils";
import { AdvancedSettingsAccordion } from "@/ui/features/retirement/advanced/AdvancedSettingsAccordion";
import { BridgeEventsAccordion } from "@/ui/features/retirement/events/BridgeEventsAccordion";
import { scenarioDtoToParams } from "@/ui/features/retirement/retirement.helpers";

beforeAll(() => {
  installResizeObserverStub();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function StatefulBridgeEventsHarness({
  initialEvents = [],
  referenceInflationBps = 200,
}: {
  readonly initialEvents?: CashFlowEventDto[];
  readonly referenceInflationBps?: number;
}) {
  const [events, setEvents] = useState<CashFlowEventDto[]>(initialEvents);
  return (
    <BridgeEventsAccordion
      events={events}
      targetRetirementAge={58}
      publicPensionStartAge={65}
      horizonAge={92}
      referenceInflationBps={referenceInflationBps}
      onChangeEvents={setEvents}
    />
  );
}

function StatefulAdvancedHarness({
  initialDraft = scenarioDtoToParams(SAMPLE_SCENARIO_A),
  illiquidAssetsCents = 2_500_000,
  errors = {},
}: {
  readonly initialDraft?: RetirementScenarioParamsDto;
  readonly illiquidAssetsCents?: number;
  readonly errors?: Readonly<Record<string, string>>;
}) {
  const [draft, setDraft] = useState<RetirementScenarioParamsDto>(initialDraft);
  return (
    <AdvancedSettingsAccordion
      draft={draft}
      illiquidAssetsCents={illiquidAssetsCents}
      errors={errors}
      onUpdateDraft={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
    />
  );
}

describe("BridgeEventsAccordion y CashFlowEventDialog", () => {
  it("arranca colapsado con contador y añade eventos en 1 clic con las 4 plantillas rápidas", async () => {
    const user = userEvent.setup();
    render(<StatefulBridgeEventsHarness />);

    const trigger = screen.getByRole("button", {
      name: /Eventos puente y flujos especiales/i,
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("0 activos")).toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/Sin eventos puente configurados/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /\+ Paro \/ sin ingresos/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /\+ Convenio Especial SS/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /\+ Ingreso \/ gasto puntual/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /\+ Cambio de gasto base/i }),
    );

    expect(screen.getByText("4 activos")).toBeInTheDocument();
    expect(screen.getByText("Prestación por desempleo")).toBeInTheDocument();
    expect(screen.getByText("No indexado (erosión 2%)")).toBeInTheDocument();
    expect(
      screen.getByText("Convenio Especial Seguridad Social"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Indexado IPC").length).toBeGreaterThanOrEqual(
      3,
    );
    expect(
      screen.getByText(/-620,00 €\/mes · De 58 a 65 años \(7 años\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Ingreso puntual")).toBeInTheDocument();
  });

  it("permite crear un evento personalizado validando con Zod, editarlo y eliminarlo", async () => {
    const user = userEvent.setup();
    render(<StatefulBridgeEventsHarness />);

    await user.click(
      screen.getByRole("button", {
        name: /Eventos puente y flujos especiales/i,
      }),
    );

    await user.click(
      screen.getByRole("button", { name: /\+ Añadir evento personalizado/i }),
    );

    // Intento con campos inválidos -> muestra errores Zod inline
    await user.click(screen.getByRole("button", { name: /Guardar evento/i }));
    expect(
      await screen.findByText(/El nombre del evento es obligatorio/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/El importe del evento debe ser mayor que 0/i),
    ).toBeInTheDocument();

    // Probar edad fin < edad inicio
    await user.type(
      screen.getByLabelText("Nombre del evento"),
      "Alquiler garaje",
    );
    const amountInput = screen.getByLabelText(/Importe mensual/i);
    await user.type(amountInput, "450");
    const endAgeInput = screen.getByLabelText("Edad de fin");
    await user.clear(endAgeInput);
    await user.type(endAgeInput, "55");
    await user.click(screen.getByRole("button", { name: /Guardar evento/i }));
    expect(
      await screen.findByText(
        /La edad de fin debe ser igual o posterior a la edad de inicio/i,
      ),
    ).toBeInTheDocument();

    // Corregir edad fin y guardar
    await user.clear(endAgeInput);
    await user.type(endAgeInput, "64");
    await user.click(screen.getByRole("button", { name: /Guardar evento/i }));

    await waitFor(() => {
      expect(screen.getByText("Alquiler garaje")).toBeInTheDocument();
    });
    expect(screen.getByText("1 activo")).toBeInTheDocument();

    // Editar evento existente
    await user.click(
      screen.getByRole("button", { name: /Editar evento Alquiler garaje/i }),
    );
    const editName = await screen.findByLabelText("Nombre del evento");
    await user.clear(editName);
    await user.type(editName, "Alquiler vivienda");
    await user.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(screen.getByText("Alquiler vivienda")).toBeInTheDocument();
    });

    // Eliminar evento
    await user.click(
      screen.getByRole("button", {
        name: /Eliminar evento Alquiler vivienda/i,
      }),
    );
    expect(screen.queryByText("Alquiler vivienda")).not.toBeInTheDocument();
    expect(screen.getByText("0 activos")).toBeInTheDocument();
  });
});

describe("AdvancedSettingsAccordion", () => {
  it("despliega horizonte, retención fiscal 19% con caja azul explicativa, switch Cubo 4 e inflación 2%", async () => {
    const user = userEvent.setup();
    render(<StatefulAdvancedHarness />);

    const trigger = screen.getByRole("button", { name: /Ajustes avanzados/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByText(
        /Horizonte 92 años · Retención 19% s\/ plusvalía · Sin ilíquidos/i,
      ),
    ).toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    // Caja explicativa azul suave de plusvalía estimada
    expect(
      screen.getByText(
        /Se aplica solo sobre la fracción de plusvalía acumulada estimada/i,
      ),
    ).toBeInTheDocument();

    // Modificar horizonte
    const horizonInput = screen.getByLabelText("Edad horizonte de cálculo");
    expect(horizonInput).toHaveValue(92);
    await user.clear(horizonInput);
    await user.type(horizonInput, "95");
    expect(
      screen.getByText(/Horizonte 95 años/i),
    ).toBeInTheDocument();

    // Activar switch Cubo 4 ilíquidos
    const illiquidSwitch = screen.getByRole("switch", {
      name: /Incluir activos ilíquidos \(Cubo 4: 25\.000,00 €\)/i,
    });
    expect(illiquidSwitch).toHaveAttribute("data-state", "unchecked");
    await user.click(illiquidSwitch);
    expect(illiquidSwitch).toHaveAttribute("data-state", "checked");
    expect(screen.getByText(/Con ilíquidos/i)).toBeInTheDocument();

    // Editar retención fiscal e inflación de referencia
    const taxInput = screen.getByLabelText(
      "Retención fiscal efectiva en rescates",
    );
    await user.clear(taxInput);
    await user.type(taxInput, "21");
    expect(screen.getByText(/Retención 21% s\/ plusvalía/i)).toBeInTheDocument();

    const inflationInput = screen.getByLabelText(
      "Inflación de referencia (solo eventos no indexados)",
    );
    await user.clear(inflationInput);
    await user.type(inflationInput, "2,5");
    expect(inflationInput).toHaveValue("2,5");
  });
});
