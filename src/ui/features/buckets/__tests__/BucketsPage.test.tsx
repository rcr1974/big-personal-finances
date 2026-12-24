import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BucketsPage } from "@/ui/features/buckets/BucketsPage";
import { SAMPLE_BUCKETS_OVERVIEW } from "@/ui/features/buckets/__tests__/fixtures";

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

function renderBucketsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/buckets"]}>
        <BucketsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BucketsPage", () => {
  it("muestra los 4 KPIs, banner de aviso cuando faltan cubos/KID y abre ambos drawers", async () => {
    const user = userEvent.setup();
    const overviewWithPending = {
      ...SAMPLE_BUCKETS_OVERVIEW,
      kpis: {
        ...SAMPLE_BUCKETS_OVERVIEW.kpis,
        unassignedAssetsCount: 1,
        unassignedValueCents: 1_850_000,
        missingKidAssetsCount: 2,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => createJsonResponse(overviewWithPending)),
    );

    renderBucketsPage();

    expect(
      await screen.findByRole("heading", {
        name: "Cubos patrimoniales",
        level: 1,
      }),
    ).toBeInTheDocument();

    // 4 KPIs (espera a que resuelva GET /api/buckets)
    expect(await screen.findByText("Patrimonio total")).toBeInTheDocument();
    expect(screen.getByText("Estado de rebalanceo")).toBeInTheDocument();
    expect(screen.getByText("Riesgo medio (KID)")).toBeInTheDocument();
    expect(screen.getByText("Rentabilidad YTD (2026)")).toBeInTheDocument();
    expect(screen.getByText("2 de 4 cubos")).toBeInTheDocument();
    expect(screen.getByText("Cobertura 100,0% del patrimonio")).toBeInTheDocument();

    // Banner warning por pendientes
    expect(
      screen.getByText(/Tienes 1 activo sin cubo patrimonial/),
    ).toBeInTheDocument();

    // Abrir drawer Editar objetivos
    await user.click(screen.getByRole("button", { name: "Editar objetivos" }));
    expect(
      await screen.findByText("Editar objetivos y bandas"),
    ).toBeInTheDocument();

    // Cerrar y abrir drawer Asignar activos
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(
      screen.getAllByRole("button", { name: "Asignar activos" })[0]!,
    );
    expect(
      await screen.findByText("Asignar cubos y nivel KID"),
    ).toBeInTheDocument();
  });

  it("muestra estado Empty cuando hasData es false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse({
          ...SAMPLE_BUCKETS_OVERVIEW,
          hasData: false,
          kpis: {
            ...SAMPLE_BUCKETS_OVERVIEW.kpis,
            totalPositiveAssetsCents: 0,
            activeAccountsCount: 0,
            activeVehiclesCount: 0,
            rebalanceRequiredCount: 0,
            weightedKidHundredths: null,
            kidCoverageBps: 0,
            ytdReturnBps: null,
            ytdGainLossCents: 0,
          },
          allAssignableAssets: [],
          annualPerformance: [],
        }),
      ),
    );

    renderBucketsPage();

    expect(
      await screen.findByText("Aún no tienes patrimonio positivo clasificado"),
    ).toBeInTheDocument();
  });

  it("muestra estado Error con botón Reintentar cuando falla la API", async () => {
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
              message: "Error temporal al calcular cubos",
            },
            500,
          );
        }
        return createJsonResponse(SAMPLE_BUCKETS_OVERVIEW);
      }),
    );

    renderBucketsPage();

    expect(
      await screen.findByText("Error temporal al calcular cubos"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText("Estado de los cubos patrimoniales"),
    ).toBeInTheDocument();
  });
});
