import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  GetMonthlyCloseDraftResponseDto,
  PreviewMonthlyCloseResponseDto,
  SuggestMonthlyCloseValuationsResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { Toaster } from "@/ui/components/ui/sonner";
import { MonthlyClosePage } from "@/ui/features/monthly-close/MonthlyClosePage";
import {
  ACCOUNT_ID,
  createJsonResponse,
  installMonthlyCloseTestPolyfills,
  SAMPLE_DRAFT,
  SAMPLE_PREVIEW,
} from "./fixtures/monthly-close-page.fixtures";

beforeAll(() => {
  installMonthlyCloseTestPolyfills();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VWCE_ID = "55555555-5555-4555-8555-555555555555";
const IWDA_ID = "66666666-6666-4666-8666-666666666666";

const DRAFT_WITH_YAHOO: GetMonthlyCloseDraftResponseDto = {
  ...SAMPLE_DRAFT,
  skippedMonths: [],
  vehicleValuations: [
    {
      vehicleId: VWCE_ID,
      vehicleName: "Vanguard FTSE All-World UCITS ETF",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 598000,
      netVehicleFlowsInMonthCents: 0,
      totalValueCents: 598000,
      hasExplicitValuation: false,
      infoUnits: "45.2000",
      infoUnitPriceCents: null,
    },
    {
      vehicleId: IWDA_ID,
      vehicleName: "iShares Core MSCI World UCITS ETF",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 1000000,
      netVehicleFlowsInMonthCents: 0,
      totalValueCents: 1000000,
      hasExplicitValuation: false,
      infoUnits: "150.0000",
      infoUnitPriceCents: null,
    },
  ],
};

const SUGGESTIONS_RESPONSE: SuggestMonthlyCloseValuationsResponseDto = {
  yearMonth: "2026-11",
  isPartialMonth: false,
  priceMode: "raw",
  eligibleCount: 2,
  excludedCount: 0,
  suggestions: [
    {
      vehicleId: VWCE_ID,
      vehicleName: "Vanguard FTSE All-World UCITS ETF",
      institution: "MyInvestor",
      yahooTicker: "VWCE.DE",
      currency: "EUR",
      lastTradingDate: "2026-11-30",
      infoUnits: "45.2000",
      closePrice: "136.42",
      suggestedUnitPriceCents: 13642,
      suggestedTotalValueCents: 616618,
      previousValueCents: 598000,
      deltaVsPreviousBps: 311,
    },
    {
      vehicleId: IWDA_ID,
      vehicleName: "iShares Core MSCI World UCITS ETF",
      institution: "MyInvestor",
      yahooTicker: "IWDA.AS",
      currency: "EUR",
      lastTradingDate: "2026-11-30",
      infoUnits: "150.0000",
      closePrice: "98.00",
      suggestedUnitPriceCents: 9800,
      suggestedTotalValueCents: 1470000,
      previousValueCents: 1000000,
      deltaVsPreviousBps: 4700,
    },
  ],
  excluded: [],
};

const PREVIEW_WITH_ANOMALY: PreviewMonthlyCloseResponseDto = {
  ...SAMPLE_PREVIEW,
  anomalies: [
    {
      code: "VEHICLE_VALUATION_ANOMALY",
      entityId: IWDA_ID,
      entityName: "iShares Core MSCI World UCITS ETF",
      baselineCents: 1000000,
      proposedCents: 1470000,
      deviationRatio: 0.47,
      thresholdPct: 25,
      message:
        "iShares Core MSCI World UCITS ETF varió +47,0% respecto a la base esperada del mes.",
    },
  ],
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/monthly-close"]}>
        <Routes>
          <Route path="/monthly-close" element={<MonthlyClosePage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MonthlyClosePage — Sugerir valoraciones desde Yahoo en Paso 3", () => {
  it("vuelca sugerencias solo al borrador en memoria con badge Sugerencia Yahoo, pasa a Editado al retocar manualmente y dispara el detector ±25% en Paso 4", async () => {
    const user = userEvent.setup();
    let capturedPreview: Record<string, unknown> | null = null;
    const writeCalls: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();

        if (
          (url.startsWith("/api/monthly-close/draft") && init?.method === "PUT") ||
          url === "/api/monthly-close/execute"
        ) {
          writeCalls.push(`${init?.method ?? "GET"} ${url}`);
        }

        if (url.startsWith("/api/monthly-close/draft")) {
          return createJsonResponse(DRAFT_WITH_YAHOO);
        }
        if (
          url === "/api/monthly-close/suggest-valuations" &&
          init?.method === "POST"
        ) {
          return createJsonResponse(SUGGESTIONS_RESPONSE);
        }
        if (url === "/api/monthly-close/preview" && init?.method === "POST") {
          capturedPreview = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          return createJsonResponse(PREVIEW_WITH_ANOMALY);
        }
        return createJsonResponse({}, 404);
      }),
    );

    renderPage();

    // Ir al Paso 3
    await user.click(
      await screen.findByRole("button", {
        name: /Siguiente: Cuentas bancarias/i,
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Valorar cartera/i }),
    );

    const suggestButton = await screen.findByRole("button", {
      name: /Sugerir valoraciones desde Yahoo/i,
    });
    expect(suggestButton).toBeEnabled();
    await user.click(suggestButton);

    const applyButton = await screen.findByRole("button", {
      name: /Aplicar 2 sugerencias al borrador/i,
    });
    await user.click(applyButton);

    // Cero escrituras en BD al aplicar sugerencias
    expect(writeCalls).toEqual([]);

    // Badge Sugerencia Yahoo + desglose informativo
    expect(
      await screen.findAllByText("Sugerencia Yahoo"),
    ).toHaveLength(2);
    expect(
      screen.getByText("45,2000 part. × 136,42 € · cierre 30 nov 2026"),
    ).toBeInTheDocument();

    // Retocar manualmente VWCE -> pasa de Sugerencia Yahoo a Editado
    await user.click(
      screen.getByRole("button", {
        name: "Valoración de Vanguard FTSE All-World UCITS ETF",
      }),
    );
    const vwceInput = screen.getByLabelText(
      "Valoración de Vanguard FTSE All-World UCITS ETF",
    );
    await user.clear(vwceInput);
    await user.type(vwceInput, "6200,00{Enter}");

    expect(screen.getAllByText("Sugerencia Yahoo")).toHaveLength(1);
    expect(screen.getByText("Editado")).toBeInTheDocument();
    expect(
      screen.queryByText("45,2000 part. × 136,42 € · cierre 30 nov 2026"),
    ).not.toBeInTheDocument();

    // Avanzar a Paso 4 -> PreviewMonthlyClose recibe los valores limpios y muestra alerta ±25%
    await user.click(
      screen.getByRole("button", { name: /Siguiente: Revisar y cerrar/i }),
    );

    await waitFor(() => {
      expect(capturedPreview).not.toBeNull();
    });
    expect(capturedPreview).toEqual({
      yearMonth: "2026-11",
      flows: [
        {
          accountId: ACCOUNT_ID,
          incomeCents: 300000,
          expenseCents: 200000,
          adjustmentCents: 0,
        },
      ],
      valuations: [
        {
          vehicleId: VWCE_ID,
          totalValueCents: 620000,
          infoUnits: "45.2000",
          infoUnitPriceCents: null,
        },
        {
          vehicleId: IWDA_ID,
          totalValueCents: 1470000,
          infoUnits: "150.0000",
          infoUnitPriceCents: 9800,
        },
      ],
    });

    expect(
      await screen.findByText(/iShares Core MSCI World UCITS ETF varió \+47,0%/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Confirmar y cerrar mes/i }),
    ).toBeEnabled();
  });
});
