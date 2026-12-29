import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SAMPLE_ALL_EPISODES,
  SAMPLE_CUSTOM_CRISIS_ID,
  SAMPLE_EPISODE_2022,
  SAMPLE_EPISODE_CUSTOM_2011,
  SAMPLE_EPISODE_GFC,
  SAMPLE_STRESS_TEST_RESPONSE,
} from "@/ui/features/stress-test/__tests__/fixtures";
import {
  createJsonResponse,
  renderStressTestPage,
} from "@/ui/features/stress-test/__tests__/test-utils";
import {
  formatDeltaPp,
  formatEpisodeWindow,
  formatRunwayVsRecovery,
  formatSourceBreakdownSummary,
} from "@/ui/features/stress-test/crisis/crisis-replay.helpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("crisis-replay.helpers", () => {
  it("formatea diferenciales en puntos porcentuales sin coma flotante", () => {
    expect(formatDeltaPp(381)).toBe("+3,8 pp mejor");
    expect(formatDeltaPp(-220)).toBe("-2,2 pp peor");
    expect(formatDeltaPp(0)).toBe("En línea (0,0 pp)");
  });

  it("formatea colchón frente a recuperación, ventana pico-valle y cobertura de fuentes", () => {
    expect(formatRunwayVsRecovery(113, 18)).toBe("11,3 m / 18 m");
    expect(formatRunwayVsRecovery(null, 18)).toBe("N/D / 18 m");
    expect(formatEpisodeWindow("2021-12", "2022-09")).toBe("Dic 21 → Sep 22");
    expect(formatEpisodeWindow("2021-12", "2022-09", "–")).toBe("Dic 21–Sep 22");
    expect(
      formatSourceBreakdownSummary({
        realDataCount: 3,
        categoryProxyCount: 1,
        manualOverrideCount: 1,
        realDataValueCents: 0,
        categoryProxyValueCents: 0,
        manualOverrideValueCents: 0,
      }),
    ).toBe("3 reales · 1 proxy · 1 manual");
    expect(
      formatSourceBreakdownSummary({
        realDataCount: 1,
        categoryProxyCount: 0,
        manualOverrideCount: 2,
        realDataValueCents: 0,
        categoryProxyValueCents: 0,
        manualOverrideValueCents: 0,
      }),
    ).toBe("1 real · 0 proxy · 2 manual");
  });
});

describe("CrisisReplayTabPanel — Pestaña Replay de crisis históricas", () => {
  it("renderiza selector de 4 episodios curados + personalizado, 4 KPIs, comparativa con nota, tabla resumen y tabla vehículo a vehículo", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(SAMPLE_STRESS_TEST_RESPONSE)),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");

    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    // 1. Selector de episodios
    expect(
      await screen.findByText("Episodio histórico a simular (en EUR)"),
    ).toBeInTheDocument();
    expect(screen.getByText("5 episodios")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Añadir episodio histórico/i }),
    ).toBeInTheDocument();

    const selectorGroup = screen.getByRole("group", {
      name: /Seleccionar episodio histórico/i,
    });
    expect(
      within(selectorGroup).getByRole("button", {
        name: /Crisis financiera global/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(selectorGroup).getByRole("button", {
        name: /Corrección de tipos y comercio/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(selectorGroup).getByRole("button", { name: /Caída rápida COVID-19/i }),
    ).toBeInTheDocument();
    expect(
      within(selectorGroup).getByRole("button", {
        name: /Shock de inflación y tipos/i,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    const customCard = within(selectorGroup).getByRole("button", {
      name: /Deuda europea 2011/i,
    });
    expect(within(customCard).getByText("Personalizado")).toBeInTheDocument();

    // 2. 4 KPIs
    expect(screen.getByText("Caída estimada de tu cartera")).toBeInTheDocument();
    expect(screen.getByText("Vs. MSCI World (EUR)")).toBeInTheDocument();
    expect(screen.getByText("Vs. Cartera 60/40 (EUR)")).toBeInTheDocument();
    expect(screen.getByText("Colchón vs. recuperación")).toBeInTheDocument();
    expect(screen.getByText("+3,8 pp mejor")).toBeInTheDocument();
    expect(screen.getByText("+2,7 pp mejor")).toBeInTheDocument();
    expect(screen.getByText("12,8 m / 18 m")).toBeInTheDocument();

    // 3. Comparativa gráfica + nota contextual
    expect(
      screen.getByText(/Comparativa del episodio/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Cartera vs. referencias")).toBeInTheDocument();
    expect(
      screen.getByText("Desglose por cubos patrimoniales"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/en 2022 la renta fija sufrió casi tanto como la renta variable/i),
    ).toBeInTheDocument();

    // 4. Tabla resumen de episodios
    expect(
      screen.getByText("Resumen comparativo de episodios históricos"),
    ).toBeInTheDocument();

    // 5. Tabla protagonista vehículo a vehículo + fila efectivo + cobertura fuentes
    expect(
      screen.getByText(
        `Impacto vehículo a vehículo en ${SAMPLE_EPISODE_2022.name}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Dato real · 100% ventana").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Ventana incompleta · usa proxy"),
    ).toBeInTheDocument();
    expect(screen.getByText("3 reales · 1 proxy · 1 manual")).toBeInTheDocument();
    expect(
      screen.getByText(/Cuentas y efectivo \(0,0% caída\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Total cartera analizada")).toBeInTheDocument();
  });

  it("permite cambiar el episodio activo desde el selector y desde la tabla resumen", async () => {
    const user = userEvent.setup();
    const requestBodies: unknown[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsed: { crisisId?: string } =
          typeof init?.body === "string"
            ? (JSON.parse(init.body) as { crisisId?: string })
            : {};
        requestBodies.push(parsed);
        const episode =
          SAMPLE_ALL_EPISODES.find((ep) => ep.id === parsed.crisisId) ??
          SAMPLE_EPISODE_2022;
        return createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          crisisReplay: {
            ...SAMPLE_STRESS_TEST_RESPONSE.crisisReplay,
            activeEpisode: episode,
          },
        });
      }),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");
    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    const selectorGroup = await screen.findByRole("group", {
      name: /Seleccionar episodio histórico/i,
    });
    await user.click(
      within(selectorGroup).getByRole("button", {
        name: /Crisis financiera global/i,
      }),
    );

    await waitFor(() => {
      expect(requestBodies).toContainEqual({
        shockBps: -2000,
        crisisId: SAMPLE_EPISODE_GFC.id,
      });
    });

    // Cambiar haciendo clic en una fila de la tabla resumen
    const summaryTable = screen.getByRole("table", {
      name: /Resumen comparativo de episodios históricos/i,
    });
    await user.click(
      within(summaryTable).getByRole("button", {
        name: "Deuda europea 2011",
      }),
    );

    await waitFor(() => {
      expect(requestBodies).toContainEqual({
        shockBps: -2000,
        crisisId: SAMPLE_EPISODE_CUSTOM_2011.id,
      });
    });
  });

  it("muestra acciones editar/eliminar solo en episodios personalizados y protege el borrado con ConfirmDialog", async () => {
    const user = userEvent.setup();
    const deletedUrls: string[] = [];
    let isDeleted = false;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (init?.method === "DELETE") {
          deletedUrls.push(url);
          isDeleted = true;
          return new Response(null, { status: 204 });
        }
        const episodes = isDeleted
          ? SAMPLE_ALL_EPISODES.filter((ep) => ep.id !== SAMPLE_CUSTOM_CRISIS_ID)
          : SAMPLE_ALL_EPISODES;
        const summaries = isDeleted
          ? SAMPLE_STRESS_TEST_RESPONSE.crisisReplay.episodeSummaries.filter(
              (row) => row.episodeId !== SAMPLE_CUSTOM_CRISIS_ID,
            )
          : SAMPLE_STRESS_TEST_RESPONSE.crisisReplay.episodeSummaries;
        return createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          episodes: [...episodes],
          crisisReplay: {
            ...SAMPLE_STRESS_TEST_RESPONSE.crisisReplay,
            episodeSummaries: summaries,
          },
        });
      }),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");
    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    const summaryTable = await screen.findByRole("table", {
      name: /Resumen comparativo de episodios históricos/i,
    });

    // Solo el episodio personalizado tiene botones de editar/eliminar
    expect(
      within(summaryTable).getAllByRole("button", { name: /^Editar episodio/i }),
    ).toHaveLength(1);
    expect(
      within(summaryTable).getAllByRole("button", {
        name: /^Eliminar episodio/i,
      }),
    ).toHaveLength(1);

    await user.click(
      within(summaryTable).getByRole("button", {
        name: /Eliminar episodio Deuda europea 2011/i,
      }),
    );

    // ConfirmDialog abierto
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Eliminar episodio personalizado"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Deuda europea 2011/i)).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Eliminar episodio" }),
    );

    await waitFor(() => {
      expect(deletedUrls).toContain(
        `/api/stress-test/custom-crises/${SAMPLE_CUSTOM_CRISIS_ID}`,
      );
    });

    await waitFor(() => {
      expect(
        within(summaryTable).queryByText("Deuda europea 2011"),
      ).not.toBeInTheDocument();
    });
  });

  it("filtra la tabla vehículo a vehículo de crisis por cubo/fuente y permite limpiar filtros", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(SAMPLE_STRESS_TEST_RESPONSE)),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");
    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    const vehiclesTable = await screen.findByRole("table", {
      name: /Impacto vehículo a vehículo/i,
    });
    expect(
      within(vehiclesTable).getByText("Vanguard Global Stock Index EUR"),
    ).toBeInTheDocument();
    expect(
      within(vehiclesTable).getByText("Fondo Mixto Dinámico"),
    ).toBeInTheDocument();

    // Filtrar por cubo Defensiva (muestra contador en píldora)
    await user.click(screen.getByRole("button", { name: "Defensiva (1)" }));
    expect(
      within(vehiclesTable).getByText("Fondo Mixto Dinámico"),
    ).toBeInTheDocument();
    expect(
      within(vehiclesTable).queryByText("Vanguard Global Stock Index EUR"),
    ).not.toBeInTheDocument();

    // Filtrar por cubo sin vehículos -> estado vacío con botón Limpiar filtros
    await user.click(screen.getByRole("button", { name: "Seguridad (0)" }));
    expect(
      screen.getByText(/Ningún vehículo coincide con los filtros/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(
      within(vehiclesTable).getByText("Vanguard Global Stock Index EUR"),
    ).toBeInTheDocument();

    // Acción Configurar disponible en cada vehículo de inversión
    const configureButtons = within(vehiclesTable).getAllByRole("button", {
      name: "Configurar",
    });
    expect(configureButtons).toHaveLength(5);
  });

  it("resetea crisisId sin disparar evaluate sobre el ID borrado al eliminar el episodio activo", async () => {
    const user = userEvent.setup();
    const evaluateBodies: Array<{ shockBps?: number; crisisId?: string }> = [];
    const postDeleteEvaluateBodies: Array<{
      shockBps?: number;
      crisisId?: string;
    }> = [];
    let isDeleted = false;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          isDeleted = true;
          return new Response(null, { status: 204 });
        }
        const parsed: { shockBps?: number; crisisId?: string } =
          typeof init?.body === "string"
            ? (JSON.parse(init.body) as { shockBps?: number; crisisId?: string })
            : {};
        evaluateBodies.push(parsed);
        if (isDeleted) {
          postDeleteEvaluateBodies.push(parsed);
          if (parsed.crisisId === SAMPLE_CUSTOM_CRISIS_ID) {
            return createJsonResponse(
              { code: "NOT_FOUND", message: "Episodio no encontrado" },
              404,
            );
          }
        }
        const episodes = isDeleted
          ? SAMPLE_ALL_EPISODES.filter((ep) => ep.id !== SAMPLE_CUSTOM_CRISIS_ID)
          : SAMPLE_ALL_EPISODES;
        const activeEpisode =
          episodes.find((ep) => ep.id === parsed.crisisId) ?? SAMPLE_EPISODE_2022;
        return createJsonResponse({
          ...SAMPLE_STRESS_TEST_RESPONSE,
          episodes: [...episodes],
          crisisReplay: {
            ...SAMPLE_STRESS_TEST_RESPONSE.crisisReplay,
            activeEpisode,
            episodeSummaries: isDeleted
              ? SAMPLE_STRESS_TEST_RESPONSE.crisisReplay.episodeSummaries.filter(
                  (row) => row.episodeId !== SAMPLE_CUSTOM_CRISIS_ID,
                )
              : SAMPLE_STRESS_TEST_RESPONSE.crisisReplay.episodeSummaries,
          },
        });
      }),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");
    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    const selectorGroup = await screen.findByRole("group", {
      name: /Seleccionar episodio histórico/i,
    });
    await user.click(
      within(selectorGroup).getByRole("button", { name: /Deuda europea 2011/i }),
    );

    await waitFor(() => {
      expect(evaluateBodies).toContainEqual({
        shockBps: -2000,
        crisisId: SAMPLE_CUSTOM_CRISIS_ID,
      });
    });

    const summaryTable = screen.getByRole("table", {
      name: /Resumen comparativo de episodios históricos/i,
    });
    await user.click(
      within(summaryTable).getByRole("button", {
        name: /Eliminar episodio Deuda europea 2011/i,
      }),
    );

    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Eliminar episodio" }),
    );

    await waitFor(() => {
      expect(evaluateBodies.at(-1)).toEqual({ shockBps: -2000 });
    });
    expect(
      postDeleteEvaluateBodies.some(
        (body) => body.crisisId === SAMPLE_CUSTOM_CRISIS_ID,
      ),
    ).toBe(false);
  });

  it("muestra 0,0% en el pie de peso de pérdida cuando ningún vehículo sufre pérdida", async () => {
    const user = userEvent.setup();
    const noLossResponse = {
      ...SAMPLE_STRESS_TEST_RESPONSE,
      crisisReplay: {
        ...SAMPLE_STRESS_TEST_RESPONSE.crisisReplay,
        estimatedImpactCents: 25_000,
        estimatedDrawdownBps: 150,
        vehicles: SAMPLE_STRESS_TEST_RESPONSE.crisisReplay.vehicles.map((v) => ({
          ...v,
          estimatedShockBps: 150,
          estimatedImpactCents: 5_000,
          lossContributionBps: 0,
        })),
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(noLossResponse)),
    );

    renderStressTestPage();
    await screen.findByText("Patrimonio analizado");
    await user.click(
      screen.getByRole("tab", { name: "Replay de crisis históricas" }),
    );

    const vehiclesTable = await screen.findByRole("table", {
      name: /Impacto vehículo a vehículo en/i,
    });
    const totalRow = within(vehiclesTable)
      .getByText("Total cartera analizada")
      .closest("tr");
    expect(totalRow).not.toBeNull();
    expect(within(totalRow!).getByText("0,0%")).toBeInTheDocument();
  });
});
