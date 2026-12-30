import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstrumentXRaySnapshotDto } from "@/shared/contracts/xray.contract";
import { XRayCompositionEditorDrawer } from "@/ui/components/domain/historical/xray/editor/XRayCompositionEditorDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";

const BASE_SNAPSHOT: InstrumentXRaySnapshotDto = {
  id: "22222222-2222-4222-8222-222222222222",
  scope: "vehicle",
  instrumentId: VEHICLE_ID,
  targetId: VEHICLE_ID,
  yahooTicker: "VWCE.DE",
  coverageStatus: "full",
  assetAllocation: { stockBps: 9900, bondBps: 0, cashBps: 100, otherBps: 0 },
  assetAllocationSource: "yahoo",
  valuation: {
    peHundredths: null,
    pbHundredths: null,
    peCategoryHundredths: null,
    pbCategoryHundredths: null,
  },
  topHoldings: [
    {
      symbol: "AAPL",
      name: "Apple Inc.",
      weightBps: 412,
      source: "yahoo",
      yahooWeightBps: null,
    },
  ],
  sectorWeights: [],
  sectorWeightsSource: "yahoo",
  compositionOrigin: "yahoo",
  totalHoldingsWeightBps: 412,
  hasWeightOverflow: false,
  fetchedAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

function wrapQuery(queryClient: QueryClient, ui: ReactNode) {
  return <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>;
}

describe("useXRayCompositionEditor (protección de borrador ante re-renders de snapshot)", () => {
  it("preserva cambios sin guardar y mantiene abierto Pegado rápido si cambia la referencia de snapshot con el drawer abierto", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      wrapQuery(
        queryClient,
        <XRayCompositionEditorDrawer
          open={true}
          onOpenChange={vi.fn()}
          scope="vehicle"
          targetId={VEHICLE_ID}
          instrumentName="Vanguard FTSE All-World"
          yahooTicker="VWCE.DE"
          snapshot={BASE_SNAPSHOT}
        />,
      ),
    );

    const weightInput = screen.getByLabelText("Peso porcentual");
    await user.clear(weightInput);
    await user.type(weightInput, "6,25");
    expect(weightInput).toHaveValue("6,25");

    await user.click(
      screen.getByRole("button", { name: /Pegado rápido \(CSV\/texto\)/i }),
    );
    expect(
      screen.getByLabelText(/Pegado rápido de posiciones/i),
    ).toBeInTheDocument();

    // Simula refetch / nueva referencia de snapshot mientras el usuario está editando
    rerender(
      wrapQuery(
        queryClient,
        <XRayCompositionEditorDrawer
          open={true}
          onOpenChange={vi.fn()}
          scope="vehicle"
          targetId={VEHICLE_ID}
          instrumentName="Vanguard FTSE All-World"
          yahooTicker="VWCE.DE"
          snapshot={{ ...BASE_SNAPSHOT }}
        />,
      ),
    );

    expect(screen.getByLabelText("Peso porcentual")).toHaveValue("6,25");
    expect(
      screen.getByLabelText(/Pegado rápido de posiciones/i),
    ).toBeInTheDocument();

    // Al cerrar y volver a abrir sí reinicia al snapshot original
    rerender(
      wrapQuery(
        queryClient,
        <XRayCompositionEditorDrawer
          open={false}
          onOpenChange={vi.fn()}
          scope="vehicle"
          targetId={VEHICLE_ID}
          instrumentName="Vanguard FTSE All-World"
          yahooTicker="VWCE.DE"
          snapshot={BASE_SNAPSHOT}
        />,
      ),
    );
    rerender(
      wrapQuery(
        queryClient,
        <XRayCompositionEditorDrawer
          open={true}
          onOpenChange={vi.fn()}
          scope="vehicle"
          targetId={VEHICLE_ID}
          instrumentName="Vanguard FTSE All-World"
          yahooTicker="VWCE.DE"
          snapshot={BASE_SNAPSHOT}
        />,
      ),
    );

    expect(screen.getByLabelText("Peso porcentual")).toHaveValue("4,12");
    expect(
      screen.queryByLabelText(/Pegado rápido de posiciones/i),
    ).not.toBeInTheDocument();
  });
});
