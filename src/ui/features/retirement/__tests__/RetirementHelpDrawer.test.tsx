import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_PENSION_CONVERSION_RESPONSE } from "@/ui/features/retirement/__tests__/fixtures";
import {
  createJsonResponse,
  createTestQueryClient,
} from "@/ui/features/retirement/__tests__/test-utils";
import { RetirementHelpDrawer } from "@/ui/features/retirement/help/RetirementHelpDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderHelpDrawer(props?: {
  readonly open?: boolean;
  readonly withdrawalTaxRateBps?: number;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onApplyPensionNetCents?: (cents: number) => void;
}) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <RetirementHelpDrawer
        open={props?.open ?? true}
        onOpenChange={props?.onOpenChange ?? vi.fn()}
        withdrawalTaxRateBps={props?.withdrawalTaxRateBps ?? 1900}
        onApplyPensionNetCents={props?.onApplyPensionNetCents ?? vi.fn()}
      />
    </QueryClientProvider>,
  );
}

describe("RetirementHelpDrawer y PensionConverterCard", () => {
  it("convierte 14 pagas brutas a 12 pagas netas vía POST /api/retirement/convert-pension y aplica al escenario", async () => {
    const user = userEvent.setup();
    const requestBodies: Record<string, unknown>[] = [];
    const onApply = vi.fn();
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.endsWith("/api/retirement/convert-pension")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as Record<
            string,
            unknown
          >;
          requestBodies.push(body);
          if (body.grossMonthly14PaymentsCents === 200_000) {
            return createJsonResponse({
              grossAnnualCents: 2_800_000,
              netAnnualCents: 2_408_000,
              netMonthly12PaymentsCents: 200_667,
            });
          }
          return createJsonResponse(SAMPLE_PENSION_CONVERSION_RESPONSE);
        }
        return createJsonResponse({ code: "NOT_FOUND", message: "No encontrado" }, 404);
      }),
    );

    renderHelpDrawer({
      onApplyPensionNetCents: onApply,
      onOpenChange,
    });

    // Cabecera del drawer
    expect(
      await screen.findByText("¿De dónde saco estos datos?"),
    ).toBeInTheDocument();

    // Conversión inicial ejecutada contra el backend (1.950 € / 14% -> 1.956,50 €/mes)
    expect(await screen.findByText("1.956,50 €/mes")).toBeInTheDocument();
    expect(
      screen.getByText(/27\.300,00 € brutos\/año → 23\.478,00 € netos\/año/i),
    ).toBeInTheDocument();
    expect(requestBodies[0]).toEqual({
      grossMonthly14PaymentsCents: 195_000,
      estimatedIrpfBps: 1400,
    });

    // Editar importe bruto -> nueva petición al backend
    const grossInput = screen.getByLabelText("Bruto mensual (14 pagas)");
    await user.clear(grossInput);
    await user.type(grossInput, "2000");

    expect(await screen.findByText("2.006,67 €/mes")).toBeInTheDocument();

    // Aplicar al escenario
    await user.click(
      screen.getByRole("button", { name: /Aplicar al escenario/i }),
    );
    expect(onApply).toHaveBeenCalledWith(200_667);

    // Fuentes oficiales de España y nota metodológica fiscal del 19%
    expect(screen.getByText(/Import@ss \(Seguridad Social\)/i)).toBeInTheDocument();
    expect(screen.getByText(/SEPE \(Prestación por desempleo\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Convenio Especial Seguridad Social/i)).toBeInTheDocument();
    expect(screen.getByText(/AEAT \(Calculadora de retenciones\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Cómo interpretar las cifras y la fiscalidad \(19%\)/i),
    ).toBeInTheDocument();
  });

  it("muestra validación Zod inline y error de API con botón Reintentar", async () => {
    const user = userEvent.setup();
    let failFirst = true;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (failFirst) {
          return createJsonResponse(
            {
              code: "INTERNAL_ERROR",
              message: "Servicio de conversión no disponible",
            },
            500,
          );
        }
        return createJsonResponse(SAMPLE_PENSION_CONVERSION_RESPONSE);
      }),
    );

    renderHelpDrawer({ withdrawalTaxRateBps: 2100 });

    expect(
      await screen.findByText("Servicio de conversión no disponible"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Cómo interpretar las cifras y la fiscalidad \(21%\)/i),
    ).toBeInTheDocument();

    // Reintentar tras fallo de API
    failFirst = false;
    await user.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(await screen.findByText("1.956,50 €/mes")).toBeInTheDocument();

    // Validación Zod: IRPF superior al 50%
    const irpfInput = screen.getByLabelText("IRPF estimado (%)");
    await user.clear(irpfInput);
    await user.type(irpfInput, "60");

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /IRPF debe estar entre 0% y 50%/i,
      );
    });
    expect(
      screen.getByRole("button", { name: /Aplicar al escenario/i }),
    ).toBeDisabled();
  });
});
