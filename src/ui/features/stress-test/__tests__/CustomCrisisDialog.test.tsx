import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StressTestEpisodeDto } from "@/shared/contracts/stress-test.contract";
import {
  SAMPLE_CUSTOM_CRISIS_ID,
  SAMPLE_EPISODE_CUSTOM_2011,
} from "@/ui/features/stress-test/__tests__/fixtures";
import {
  createJsonResponse,
  createTestQueryClient,
} from "@/ui/features/stress-test/__tests__/test-utils";
import { CustomCrisisDialog } from "@/ui/features/stress-test/modals/CustomCrisisDialog";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderCustomCrisisDialog(params?: {
  readonly episode?: StressTestEpisodeDto | null;
  readonly maxYearMonth?: string;
  readonly onOpenChange?: (open: boolean) => void;
}) {
  const queryClient = createTestQueryClient();
  const onOpenChange = params?.onOpenChange ?? vi.fn();

  return {
    onOpenChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <CustomCrisisDialog
          open
          episode={params?.episode ?? null}
          maxYearMonth={params?.maxYearMonth ?? "2026-12"}
          onOpenChange={onOpenChange}
        />
      </QueryClientProvider>,
    ),
  };
}

async function fillAllTenFields(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
) {
  await user.type(
    within(dialog).getByLabelText(/Nombre del episodio/i),
    "Crisis de deuda europea (2011)",
  );
  await user.type(
    within(dialog).getByLabelText(/Mes pico/i),
    "2011-04",
  );
  await user.type(
    within(dialog).getByLabelText(/Mes valle/i),
    "2011-09",
  );
  await user.type(
    within(dialog).getByLabelText(/Meses recuperación/i),
    "14",
  );
  await user.type(
    within(dialog).getByLabelText(/Caída MSCI World EUR/i),
    "-19,2",
  );
  await user.type(
    within(dialog).getByLabelText(/Caída Cartera 60\/40 global EUR/i),
    "-11,4",
  );
  await user.type(
    within(dialog).getByLabelText(/Renta fija agregada EUR/i),
    "+1,8",
  );
  await user.type(
    within(dialog).getByLabelText(/Monetario y liquidez EUR/i),
    "+0,5",
  );
  await user.type(
    within(dialog).getByLabelText(/Oro \/ materias primas EUR/i),
    "+18,5",
  );
  await user.type(
    within(dialog).getByLabelText(/Alternativos e ilíquidos/i),
    "-6,5",
  );
}

describe("CustomCrisisDialog", () => {
  it("muestra la guía de 4 pasos, fuentes recomendadas, contador 0 de 10 y bloquea Guardar episodio inicialmente", () => {
    renderCustomCrisisDialog();

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Añadir episodio histórico de crisis"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("0 de 10 datos obligatorios completos"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Cómo preparar un episodio válido en EUR"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Define la ventana pico → valle"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Usa rentabilidades acumuladas en EUR"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Completa las 6 referencias de activos"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Tiempo de recuperación orientativo"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Curvo Backtest, JustETF/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Morningstar o Investing\.com/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Completa los 10 campos obligatorios pendientes/i,
      ),
    ).toBeInTheDocument();

    expect(
      within(dialog).getByRole("button", { name: "Guardar episodio" }),
    ).toBeDisabled();
  });

  it("mantiene bloqueado Guardar episodio con datos incompletos, mes valle anterior al pico o MSCI World positivo", async () => {
    const user = userEvent.setup();
    renderCustomCrisisDialog({ maxYearMonth: "2026-12" });

    const dialog = screen.getByRole("dialog");
    const saveButton = within(dialog).getByRole("button", {
      name: "Guardar episodio",
    });

    await fillAllTenFields(user, dialog);
    expect(
      within(dialog).getByText("10 de 10 datos obligatorios completos"),
    ).toBeInTheDocument();
    expect(saveButton).toBeEnabled();

    // 1. Dejar 1 campo vacío -> 9 de 10 -> bloqueado
    const altInput = within(dialog).getByLabelText(/Alternativos e ilíquidos/i);
    await user.clear(altInput);
    expect(
      within(dialog).getByText("9 de 10 datos obligatorios completos"),
    ).toBeInTheDocument();
    expect(saveButton).toBeDisabled();
    await user.type(altInput, "-6,5");
    expect(saveButton).toBeEnabled();

    // 2. Mes valle anterior al pico -> bloqueado y aria-invalid
    const troughInput = within(dialog).getByLabelText(/Mes valle/i);
    await user.clear(troughInput);
    await user.type(troughInput, "2011-01");
    expect(troughInput).toHaveAttribute("aria-invalid", "true");
    expect(
      within(dialog).getByText(
        /El mes valle debe ser igual o posterior al mes pico/i,
      ),
    ).toBeInTheDocument();
    expect(saveButton).toBeDisabled();
    await user.clear(troughInput);
    await user.type(troughInput, "2011-09");
    expect(saveButton).toBeEnabled();

    // 3. Mes valle posterior a maxYearMonth -> bloqueado
    await user.clear(troughInput);
    await user.type(troughInput, "2027-02");
    expect(troughInput).toHaveAttribute("aria-invalid", "true");
    expect(saveButton).toBeDisabled();
    await user.clear(troughInput);
    await user.type(troughInput, "2011-09");
    expect(saveButton).toBeEnabled();

    // 4. MSCI World positivo -> bloqueado
    const msciInput = within(dialog).getByLabelText(/Caída MSCI World EUR/i);
    await user.clear(msciInput);
    await user.type(msciInput, "+5,0");
    expect(msciInput).toHaveAttribute("aria-invalid", "true");
    expect(saveButton).toBeDisabled();
  });

  it("permite crear un episodio al completar válidamente los 10/10 campos enviando POST", async () => {
    const user = userEvent.setup();
    const postBodies: unknown[] = [];
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST" && typeof init.body === "string") {
          postBodies.push(JSON.parse(init.body));
        }
        return createJsonResponse(
          {
            id: SAMPLE_CUSTOM_CRISIS_ID,
            name: "Crisis de deuda europea (2011)",
            peakMonth: "2011-04",
            troughMonth: "2011-09",
            recoveryMonths: 14,
            msciWorldDrawdownBps: -1920,
            balanced6040DrawdownBps: -1140,
            bondEurDrawdownBps: 180,
            cashEurDrawdownBps: 50,
            goldEurDrawdownBps: 1850,
            alternativesDrawdownBps: -650,
            description: "Tensiones soberanas en la eurozona.",
            createdAt: "2026-12-29T20:00:00.000Z",
            updatedAt: "2026-12-29T20:00:00.000Z",
          },
          201,
        );
      }),
    );

    renderCustomCrisisDialog({ onOpenChange });
    const dialog = screen.getByRole("dialog");

    await fillAllTenFields(user, dialog);
    await user.type(
      within(dialog).getByLabelText(/Nota descriptiva/i),
      "Tensiones soberanas en la eurozona.",
    );

    const saveButton = within(dialog).getByRole("button", {
      name: "Guardar episodio",
    });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(postBodies).toEqual([
        {
          name: "Crisis de deuda europea (2011)",
          peakMonth: "2011-04",
          troughMonth: "2011-09",
          recoveryMonths: 14,
          msciWorldDrawdownBps: -1920,
          balanced6040DrawdownBps: -1140,
          bondEurDrawdownBps: 180,
          cashEurDrawdownBps: 50,
          goldEurDrawdownBps: 1850,
          alternativesDrawdownBps: -650,
          description: "Tensiones soberanas en la eurozona.",
        },
      ]);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("precarga 10/10 en modo edición, bloquea si se borra un dato obligatorio y envía PATCH al guardar", async () => {
    const user = userEvent.setup();
    const patchCalls: Array<{ url: string; body: unknown }> = [];
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (init?.method === "PATCH" && typeof init.body === "string") {
          patchCalls.push({ url, body: JSON.parse(init.body) });
        }
        return createJsonResponse({
          id: SAMPLE_CUSTOM_CRISIS_ID,
          name: "Deuda europea 2011 (ajustada)",
          peakMonth: "2011-05",
          troughMonth: "2011-10",
          recoveryMonths: 16,
          msciWorldDrawdownBps: -1920,
          balanced6040DrawdownBps: -1040,
          bondEurDrawdownBps: -320,
          cashEurDrawdownBps: 40,
          goldEurDrawdownBps: 1450,
          alternativesDrawdownBps: -1100,
          description: "Crisis de deuda soberana europea en EUR.",
          createdAt: "2026-12-20T10:00:00.000Z",
          updatedAt: "2026-12-29T20:05:00.000Z",
        });
      }),
    );

    renderCustomCrisisDialog({
      episode: SAMPLE_EPISODE_CUSTOM_2011,
      onOpenChange,
    });
    const dialog = screen.getByRole("dialog");

    expect(
      within(dialog).getByText("Editar episodio histórico de crisis"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("10 de 10 datos obligatorios completos"),
    ).toBeInTheDocument();

    const saveButton = within(dialog).getByRole("button", {
      name: "Guardar episodio",
    });
    expect(saveButton).toBeEnabled();

    const nameInput = within(dialog).getByLabelText(/Nombre del episodio/i);
    await user.clear(nameInput);
    expect(saveButton).toBeDisabled();

    await user.type(nameInput, "Deuda europea 2011 (ajustada)");
    const recoveryInput = within(dialog).getByLabelText(/Meses recuperación/i);
    await user.clear(recoveryInput);
    await user.type(recoveryInput, "16");

    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(patchCalls).toHaveLength(1);
      expect(patchCalls[0]?.url).toBe(
        `/api/stress-test/custom-crises/${SAMPLE_CUSTOM_CRISIS_ID}`,
      );
      expect(patchCalls[0]?.body).toMatchObject({
        name: "Deuda europea 2011 (ajustada)",
        recoveryMonths: 16,
      });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("mantiene abierto el modal cuando la API rechaza el guardado con error", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse(
          {
            code: "VALIDATION_ERROR",
            message: "No puedes guardar más de 100 episodios.",
          },
          400,
        ),
      ),
    );

    renderCustomCrisisDialog({
      episode: SAMPLE_EPISODE_CUSTOM_2011,
      onOpenChange,
    });
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Guardar episodio" }),
    );

    await waitFor(() => {
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });
  });
});
