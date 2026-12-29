import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StressTestVehicleImpactDto } from "@/shared/contracts/stress-test.contract";
import {
  SAMPLE_STRESS_TEST_RESPONSE,
  SAMPLE_VEHICLE_MIXTO_ID,
  SAMPLE_VEHICLE_PENSION_ID,
  SAMPLE_VEHICLE_VANGUARD_ID,
} from "@/ui/features/stress-test/__tests__/fixtures";
import {
  createJsonResponse,
  createTestQueryClient,
} from "@/ui/features/stress-test/__tests__/test-utils";
import { StressTestAssumptionDrawer } from "@/ui/features/stress-test/modals/StressTestAssumptionDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function findSampleVehicle(vehicleId: string): StressTestVehicleImpactDto {
  const found = SAMPLE_STRESS_TEST_RESPONSE.sensitivity.vehicles.find(
    (v) => v.vehicleId === vehicleId,
  );
  if (found === undefined) {
    throw new Error(`Missing fixture vehicle ${vehicleId}`);
  }
  return found;
}

function renderDrawer(
  vehicle: StressTestVehicleImpactDto,
  onOpenChange: (open: boolean) => void = vi.fn(),
) {
  const queryClient = createTestQueryClient();

  return {
    onOpenChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <StressTestAssumptionDrawer
          open
          vehicle={vehicle}
          proxyCatalog={SAMPLE_STRESS_TEST_RESPONSE.proxyCatalog}
          onOpenChange={onOpenChange}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("StressTestAssumptionDrawer", () => {
  it("muestra tarjeta de contexto y diagnóstico degradado a proxy cuando R² < 30%", () => {
    const mixto = findSampleVehicle(SAMPLE_VEHICLE_MIXTO_ID);
    renderDrawer(mixto);

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Configurar supuestos de estrés"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Fondo Mixto Dinámico")).toBeInTheDocument();
    expect(within(dialog).getByText("19.830,00 €")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Calidad del histórico propio frente a MSCI World (EUR)",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Degradado a proxy")).toBeInTheDocument();
    expect(within(dialog).getByText("48 meses")).toBeInTheDocument();
    expect(within(dialog).getByText(/16 bajistas/i)).toBeInTheDocument();
    expect(within(dialog).getByText("14,0%")).toBeInTheDocument();
    expect(within(dialog).getByText("65,0%")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/El R² es inferior al 30%/i),
    ).toBeInTheDocument();

    // Sin supuesto previo guardado -> Restablecer por defecto deshabilitado
    expect(
      within(dialog).getByRole("button", { name: "Restablecer por defecto" }),
    ).toBeDisabled();
  });

  it("muestra estado Dato real apto cuando el histórico cumple R² >= 30% y muestra >= 24m", () => {
    const vanguard = findSampleVehicle(SAMPLE_VEHICLE_VANGUARD_ID);
    renderDrawer(vanguard);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Dato real apto")).toBeInTheDocument();
    expect(within(dialog).getByText("60 meses")).toBeInTheDocument();
    expect(within(dialog).getByText("91,0%")).toBeInTheDocument();
    expect(within(dialog).getByText("102,0%")).toBeInTheDocument();
  });

  it("actualiza el preview de los 6 proxies (2008 | 2018 | 2020 | 2022) y mantiene bloqueados los campos manuales fuera de modo manual", async () => {
    const user = userEvent.setup();
    const mixto = findSampleVehicle(SAMPLE_VEHICLE_MIXTO_ID);
    renderDrawer(mixto);

    const dialog = screen.getByRole("dialog");
    const sensitivityInput = within(dialog).getByLabelText(
      /Sensibilidad a caídas de bolsa/i,
    );
    const crisisInput = within(dialog).getByLabelText(
      /Caída estimada en crisis histórica/i,
    );
    expect(sensitivityInput).toBeDisabled();
    expect(crisisInput).toBeDisabled();

    // Proxy inicial del fixture: mixed_balanced_eur -> 64% Downside Capture, 2008: -27,2%
    expect(
      within(dialog).getByText("64% Downside Capture"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("-27,2%")).toBeInTheDocument();

    // Cambiar proxy a Renta fija agregada (EUR) -> 20% Downside Capture, 2008: +2,5%, 2022: -16,4%
    await user.click(within(dialog).getByLabelText("Proxy de categoría"));
    await user.click(
      screen.getByRole("option", { name: "Renta fija agregada (EUR)" }),
    );

    expect(
      within(dialog).getByText("20% Downside Capture"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("+2,5%")).toBeInTheDocument();
    expect(within(dialog).getByText("+0,6%")).toBeInTheDocument();
    expect(within(dialog).getByText("-2,1%")).toBeInTheDocument();
    expect(within(dialog).getByText("-16,4%")).toBeInTheDocument();
  });

  it("valida campos manuales con Zod, actualiza ejemplo en vivo ante -20% y envía PUT al guardar", async () => {
    const user = userEvent.setup();
    const putBodies: unknown[] = [];
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "PUT" && typeof init.body === "string") {
          putBodies.push(JSON.parse(init.body));
        }
        return createJsonResponse({
          id: "12345678-1234-4123-8123-123456789012",
          vehicleId: SAMPLE_VEHICLE_MIXTO_ID,
          mode: "manual",
          proxyKey: "mixed_balanced_eur",
          manualSensitivityBps: 5000,
          manualCrisisShockBps: -1500,
          notes: "Bono duración larga",
          updatedAt: "2026-12-29T20:00:00.000Z",
        });
      }),
    );

    const mixto = findSampleVehicle(SAMPLE_VEHICLE_MIXTO_ID);
    renderDrawer(mixto, onOpenChange);

    const dialog = screen.getByRole("dialog");

    // Cambiar a Estimación manual
    await user.click(
      within(dialog).getByRole("radio", { name: /Estimación manual/i }),
    );

    const sensitivityInput = within(dialog).getByLabelText(
      /Sensibilidad a caídas de bolsa/i,
    );
    const crisisInput = within(dialog).getByLabelText(
      /Caída estimada en crisis histórica/i,
    );
    expect(sensitivityInput).toBeEnabled();
    expect(crisisInput).toBeEnabled();

    // Intentar guardar vacío -> errores inline Zod sin lanzar PUT
    await user.clear(sensitivityInput);
    await user.clear(crisisInput);
    await user.click(
      within(dialog).getByRole("button", { name: "Guardar supuesto" }),
    );

    expect(sensitivityInput).toHaveAttribute("aria-invalid", "true");
    expect(crisisInput).toHaveAttribute("aria-invalid", "true");
    expect(putBodies).toHaveLength(0);

    // Rellenar sensibilidad 50% -> preview en vivo -10,0% ante -20%
    await user.type(sensitivityInput, "50");
    expect(
      within(dialog).getByText(/En -20% de bolsa caería -10,0%/i),
    ).toBeInTheDocument();

    // También soporta sensibilidad negativa extrema (-150% -> rango -200%..+300%)
    await user.clear(sensitivityInput);
    await user.type(sensitivityInput, "-150");
    expect(
      within(dialog).getByText(/En -20% de bolsa subiría \+30,0%/i),
    ).toBeInTheDocument();

    // Valor final para guardar: 50% y -15% con nota
    await user.clear(sensitivityInput);
    await user.type(sensitivityInput, "50");
    await user.type(crisisInput, "-15");

    const notesInput = within(dialog).getByLabelText(
      /Notas de este supuesto/i,
    );
    await user.type(notesInput, "Bono duración larga");

    await user.click(
      within(dialog).getByRole("button", { name: "Guardar supuesto" }),
    );

    await waitFor(() => {
      expect(putBodies).toEqual([
        {
          mode: "manual",
          proxyKey: "mixed_balanced_eur",
          manualSensitivityBps: 5000,
          manualCrisisShockBps: -1500,
          notes: "Bono duración larga",
        },
      ]);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("permite restablecer por defecto un vehículo con supuesto persistido enviando DELETE", async () => {
    const user = userEvent.setup();
    const deletedUrls: string[] = [];
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (init?.method === "DELETE") {
          deletedUrls.push(url);
        }
        return new Response(null, { status: 204 });
      }),
    );

    const pension = findSampleVehicle(SAMPLE_VEHICLE_PENSION_ID);
    renderDrawer(pension, onOpenChange);

    const dialog = screen.getByRole("dialog");
    const resetButton = within(dialog).getByRole("button", {
      name: "Restablecer por defecto",
    });
    expect(resetButton).toBeEnabled();

    await user.click(resetButton);

    await waitFor(() => {
      expect(deletedUrls).toContain(
        `/api/stress-test/assumptions/${SAMPLE_VEHICLE_PENSION_ID}`,
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("mantiene abierto el drawer si la API devuelve error al guardar o restablecer", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse(
          { code: "INTERNAL_ERROR", message: "Fallo temporal SQLite" },
          500,
        ),
      ),
    );

    const pension = findSampleVehicle(SAMPLE_VEHICLE_PENSION_ID);
    renderDrawer(pension, onOpenChange);

    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Guardar supuesto" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Restablecer por defecto" }),
    );

    await waitFor(() => {
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });
  });
});
