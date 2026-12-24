import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateBucketTargetsInput } from "@/shared/contracts/buckets.contract";
import { BucketTargetsDrawer } from "@/ui/features/buckets/BucketTargetsDrawer";
import { SAMPLE_BUCKETS_OVERVIEW } from "@/ui/features/buckets/__tests__/fixtures";

afterEach(() => {
  cleanup();
});

describe("BucketTargetsDrawer", () => {
  it("muestra la suma en vivo, bloquea/muestra error si suma != 100,00% y permite restaurar sugeridos", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateBucketTargetsInput) => void>();

    render(
      <BucketTargetsDrawer
        open={true}
        onOpenChange={vi.fn()}
        buckets={SAMPLE_BUCKETS_OVERVIEW.buckets}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("Editar objetivos y bandas")).toBeInTheDocument();
    expect(screen.getByText(/Suma de objetivos: 100,00%/)).toBeInTheDocument();
    expect(screen.getByText("Configuración válida")).toBeInTheDocument();
    expect(
      screen.getByText("Rango sin alerta: 10,00% – 20,00%"),
    ).toBeInTheDocument();

    // Cambiar Cubo 1 a 20,00% -> suma = 105,00% -> botón Guardar deshabilitado y alerta de suma
    const bucket1Target = screen.getByLabelText(
      "Objetivo (%) de Cubo 1: Seguridad y liquidez",
    );
    await user.clear(bucket1Target);
    await user.type(bucket1Target, "20,00");

    expect(screen.getByText(/Suma de objetivos: 105,00%/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Guardar objetivos" }),
    ).toBeDisabled();

    // Restaurar sugeridos vuelve a 15 / 35 / 40 / 10 y ±5,00%
    await user.click(
      screen.getByRole("button", { name: "Restaurar sugeridos" }),
    );
    expect(screen.getByText(/Suma de objetivos: 100,00%/)).toBeInTheDocument();
    expect(bucket1Target).toHaveValue("15,00");
    expect(
      screen.getByRole("button", { name: "Guardar objetivos" }),
    ).toBeEnabled();

    // Ajustar a 20 / 30 / 40 / 10 con tolerancia 4,00% en Cubo 1 y guardar
    const bucket2Target = screen.getByLabelText(
      "Objetivo (%) de Cubo 2: Renta defensiva y generación de renta",
    );
    const bucket1Tolerance = screen.getByLabelText(
      "Tolerancia (± pp) de Cubo 1: Seguridad y liquidez",
    );

    await user.clear(bucket1Target);
    await user.type(bucket1Target, "20,00");
    await user.clear(bucket2Target);
    await user.type(bucket2Target, "30,00");
    await user.clear(bucket1Tolerance);
    await user.type(bucket1Tolerance, "4,00");

    expect(
      screen.getByText("Rango sin alerta: 16,00% – 24,00%"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Guardar objetivos" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      targets: [
        { bucketKey: "safety_liquidity", targetBps: 2000, toleranceBps: 400 },
        { bucketKey: "defensive_income", targetBps: 3000, toleranceBps: 500 },
        { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
        {
          bucketKey: "alternatives_illiquid",
          targetBps: 1000,
          toleranceBps: 500,
        },
      ],
    });
  });

  it("muestra error inline ante un porcentaje inválido fuera de rango", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: UpdateBucketTargetsInput) => void>();

    render(
      <BucketTargetsDrawer
        open={true}
        onOpenChange={vi.fn()}
        buckets={SAMPLE_BUCKETS_OVERVIEW.buckets}
        onSubmit={onSubmit}
      />,
    );

    const bucket1Target = screen.getByLabelText(
      "Objetivo (%) de Cubo 1: Seguridad y liquidez",
    );
    await user.clear(bucket1Target);
    await user.type(bucket1Target, "-5");

    expect(bucket1Target).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText("Introduce un porcentaje entre 0,00% y 100,00%"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Guardar objetivos" }),
    ).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
