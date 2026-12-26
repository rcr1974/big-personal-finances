import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type {
  CopyWatchlistToAnalysisResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { instrumentsKeys } from "@/ui/api/instruments.api";
import { watchlistKeys } from "@/ui/api/watchlist.api";
import { CopyToAnalysisDialog } from "@/ui/features/watchlist/CopyToAnalysisDialog";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const WATCHLIST_ID = "22222222-2222-4222-8222-222222222222";
const VEHICLE_MATCHED_ID = "44444444-4444-4444-8444-444444444444";
const VEHICLE_OTHER_ID = "55555555-5555-4555-8555-555555555555";
const ANALYSIS_ID = "66666666-6666-4666-8666-666666666666";

const SAMPLE_INSTRUMENT: WatchlistInstrumentDto = {
  id: WATCHLIST_ID,
  name: "Fidelity MSCI World Index Fund",
  isin: "IE00BYX5NX33",
  ticker: "FMWI",
  yahooTicker: null,
  morningstarId: "F00000X06T",
  type: "fund",
  assetManager: "Fidelity International",
  category: null,
  aumMillions: null,
  aumCurrency: null,
  dividendYieldBps: null,
  terBps: 12,
  benchmarkInstrumentId: null,
  benchmarkInstrumentName: null,
  benchmarkLabel: null,
  linkedVehicleId: null,
  inPortfolio: true,
  matchedVehicleId: VEHICLE_MATCHED_ID,
  matchedVehicleName: "Vanguard Global Stock Index",
  benchmarkKey: null,
  isBenchmark: false,
  description: null,
  notes: null,
  links: [],
  tags: [],
  annualYearsCount: 8,
  monthlyRecordsCount: 33,
  firstYear: 2019,
  lastYear: 2026,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const VEHICLES: VehicleDto[] = [
  {
    id: VEHICLE_OTHER_ID,
    name: "iShares Core S&P 500",
    isinOrTicker: "IE00B5BMR087",
    yahooTicker: null,
    type: "etf",
    institution: "Interactive Brokers",
    initialValueCents: 300_000,
    currentValueCents: 350_000,
    startMonth: "2025-01",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: null,
    kidRiskLevel: null,
    hasHistory: false,
    archivedAt: null,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  },
  {
    id: VEHICLE_MATCHED_ID,
    name: "Vanguard Global Stock Index",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: null,
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 500_000,
    currentValueCents: 600_000,
    startMonth: "2025-01",
    infoUnits: null,
    infoUnitPriceCents: null,
    infoUpdatedAt: null,
    bucketKey: null,
    kidRiskLevel: null,
    hasHistory: false,
    archivedAt: null,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  },
];

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderCopyDialog(
  props?: Partial<Parameters<typeof CopyToAnalysisDialog>[0]>,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const onOpenChange = props?.onOpenChange ?? vi.fn();
  const onCopied = props?.onCopied ?? vi.fn();

  const view = render(
    <QueryClientProvider client={queryClient}>
      <CopyToAnalysisDialog
        open={true}
        onOpenChange={onOpenChange}
        instrument={SAMPLE_INSTRUMENT}
        onCopied={onCopied}
        {...props}
      />
    </QueryClientProvider>,
  );

  return { queryClient, invalidateSpy, onOpenChange, onCopied, ...view };
}

describe("CopyToAnalysisDialog", () => {
  it("preselecciona matchedVehicleId con aviso de coincidencia, muestra banner de preservación, permite elegir política y copia invalidando ['watchlist'] y ['instruments']", async () => {
    const user = userEvent.setup();
    const copyResponse: CopyWatchlistToAnalysisResponseDto = {
      analysisInstrumentId: ANALYSIS_ID,
      analysisInstrumentCreated: true,
      annualCopiedCount: 8,
      annualSkippedCount: 0,
      monthlyCopiedCount: 33,
      monthlySkippedCount: 0,
    };

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === "/api/vehicles") {
          return createJsonResponse({
            vehicles: VEHICLES,
            totalActiveValueCents: 950_000,
            availableInstitutions: ["Interactive Brokers", "MyInvestor"],
          });
        }
        if (
          url.pathname === `/api/watchlist/${WATCHLIST_ID}/copy-to-analysis` &&
          init?.method === "POST"
        ) {
          return createJsonResponse(copyResponse);
        }
        return createJsonResponse(
          { code: "NOT_FOUND", message: "No encontrado" },
          404,
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const { invalidateSpy, onOpenChange, onCopied } = renderCopyDialog();

    expect(screen.getByText("Copiar histórico a Análisis")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Se copiarán 8 registros anuales y 33 registros mensuales\. El instrumento permanecerá en tu Watchlist/i,
      ),
    ).toBeInTheDocument();

    // Espera carga de vehículos y preselección automática de matchedVehicleId
    expect(
      await screen.findByText(/Coincidencia detectada con vehículo en Cartera/i),
    ).toBeInTheDocument();

    // 3 tarjetas radio de política
    const overwriteRadio = screen.getByRole("radio", {
      name: /Sobrescribir datos existentes/i,
    });
    const skipRadio = screen.getByRole("radio", {
      name: /Omitir existentes/i,
    });
    const replaceRadio = screen.getByRole("radio", {
      name: /Reemplazar serie completa/i,
    });

    expect(overwriteRadio).toBeChecked();
    expect(skipRadio).not.toBeChecked();
    expect(replaceRadio).not.toBeChecked();

    await user.click(skipRadio);
    expect(skipRadio).toBeChecked();

    const submitBtn = screen.getByRole("button", { name: "Copiar histórico" });
    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    await waitFor(() => {
      expect(onCopied).toHaveBeenCalledWith(copyResponse);
    });

    const postCall = fetchMock.mock.calls.find(
      ([arg, init]) =>
        String(arg) === `/api/watchlist/${WATCHLIST_ID}/copy-to-analysis` &&
        init?.method === "POST",
    );
    expect(postCall).toBeDefined();
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      targetVehicleId: VEHICLE_MATCHED_ID,
      conflictPolicy: "skip_conflicts",
      linkVehicle: true,
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: watchlistKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: instrumentsKeys.all,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("deshabilita el botón Copiar histórico y muestra explicación si no existen vehículos en Cartera (estado Empty)", async () => {
    const fetchMock = vi.fn(async () =>
      createJsonResponse({
        vehicles: [],
        totalActiveValueCents: 0,
        availableInstitutions: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderCopyDialog();

    expect(
      await screen.findByText(/No tienes vehículos en tu Cartera/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copiar histórico" }),
    ).toBeDisabled();
  });

  it("muestra estado Loading de vehículos y estado Error con botón Reintentar", async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    const deferred: { resolve?: (res: Response) => void } = {};
    let isFirst = true;

    const fetchMock = vi.fn(async () => {
      if (isFirst) {
        isFirst = false;
        return new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        });
      }
      if (shouldFail) {
        return createJsonResponse(
          { code: "INTERNAL_ERROR", message: "Error al listar cartera." },
          500,
        );
      }
      return createJsonResponse({
        vehicles: VEHICLES,
        totalActiveValueCents: 950_000,
        availableInstitutions: ["MyInvestor"],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCopyDialog();

    expect(
      screen.getByRole("status", { name: /Cargando vehículos de Cartera/i }),
    ).toBeInTheDocument();

    deferred.resolve?.(
      createJsonResponse(
        { code: "INTERNAL_ERROR", message: "Error al listar cartera." },
        500,
      ),
    );

    expect(
      await screen.findByText("Error al listar cartera."),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(
      await screen.findByText(/Coincidencia detectada con vehículo en Cartera/i),
    ).toBeInTheDocument();
  });

  it("muestra error de API inline si falla POST /copy-to-analysis sin cerrar el modal", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://localhost");
        if (url.pathname === "/api/vehicles") {
          return createJsonResponse({
            vehicles: VEHICLES,
            totalActiveValueCents: 950_000,
            availableInstitutions: ["MyInvestor"],
          });
        }
        if (init?.method === "POST") {
          return createJsonResponse(
            {
              code: "CONFLICT",
              message:
                "Los índices de referencia no se pueden copiar a un vehículo de Cartera.",
            },
            409,
          );
        }
        return createJsonResponse({}, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const { onOpenChange } = renderCopyDialog();

    await screen.findByText(/Coincidencia detectada con vehículo en Cartera/i);
    await user.click(screen.getByRole("button", { name: "Copiar histórico" }));

    expect(
      await screen.findByText(
        "Los índices de referencia no se pueden copiar a un vehículo de Cartera.",
      ),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
