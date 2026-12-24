import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BucketAssetItemDto,
  BulkAssignBucketsInput,
} from "@/shared/contracts/buckets.contract";
import { BulkAssignBucketsDrawer } from "@/ui/features/buckets/BulkAssignBucketsDrawer";
import {
  ACCOUNT_1_ID,
  ACCOUNT_2_ID,
  VEHICLE_1_ID,
} from "@/ui/features/buckets/__tests__/fixtures";

afterEach(() => {
  cleanup();
});

const SAMPLE_ASSETS: readonly BucketAssetItemDto[] = [
  {
    assetKind: "account",
    id: ACCOUNT_1_ID,
    name: "Cuenta Ahorro MyInvestor",
    institution: "MyInvestor",
    assetType: "savings",
    bucketKey: null,
    kidRiskLevel: null,
    valueCents: 1_850_000,
    shareBps: 1000,
    isEstimated: false,
  },
  {
    assetKind: "account",
    id: ACCOUNT_2_ID,
    name: "Cuenta Nómina ING",
    institution: "ING",
    assetType: "checking",
    bucketKey: "safety_liquidity",
    kidRiskLevel: 0,
    valueCents: 3_240_000,
    shareBps: 2000,
    isEstimated: false,
  },
  {
    assetKind: "vehicle",
    id: VEHICLE_1_ID,
    name: "Fidelity MSCI World Index Fund",
    institution: "MyInvestor",
    assetType: "fund",
    bucketKey: "liquid_growth",
    kidRiskLevel: 5,
    valueCents: 14_895_000,
    shareBps: 7000,
    isEstimated: false,
  },
];

describe("BulkAssignBucketsDrawer", () => {
  it("filtra por categoría, busca por texto, registra cambios pendientes y envía solo los activos modificados", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: BulkAssignBucketsInput) => void>();

    render(
      <BulkAssignBucketsDrawer
        open={true}
        onOpenChange={vi.fn()}
        assets={SAMPLE_ASSETS}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("Asignar cubos y nivel KID")).toBeInTheDocument();
    expect(screen.getByText("Sin cambios pendientes")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Guardar asignaciones" }),
    ).toBeDisabled();

    // Filtrar por Sin asignar (1)
    await user.click(screen.getByRole("button", { name: "Sin asignar (1)" }));
    expect(screen.getByText("Cuenta Ahorro MyInvestor")).toBeInTheDocument();
    expect(screen.queryByText("Cuenta Nómina ING")).not.toBeInTheDocument();

    // Filtrar por Vehículos (1)
    await user.click(screen.getByRole("button", { name: "Vehículos (1)" }));
    expect(
      screen.getByText("Fidelity MSCI World Index Fund"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Cuenta Ahorro MyInvestor"),
    ).not.toBeInTheDocument();

    // Volver a Todos y buscar por MyInvestor
    await user.click(screen.getByRole("button", { name: "Todos (3)" }));
    await user.type(
      screen.getByPlaceholderText("Buscar cuenta o vehículo..."),
      "Ahorro",
    );
    expect(screen.getByText("Cuenta Ahorro MyInvestor")).toBeInTheDocument();
    expect(
      screen.queryByText("Fidelity MSCI World Index Fund"),
    ).not.toBeInTheDocument();

    // Cambiar KID a 1 en Cuenta Ahorro MyInvestor
    const kidGroup = screen.getByRole("group", {
      name: "Nivel KID de Cuenta Ahorro MyInvestor",
    });
    await user.click(within(kidGroup).getByRole("button", { name: "1" }));

    expect(screen.getByText("1 cambio pendiente")).toBeInTheDocument();
    const saveButton = screen.getByRole("button", {
      name: "Guardar asignaciones",
    });
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      assignments: [
        {
          assetKind: "account",
          id: ACCOUNT_1_ID,
          kidRiskLevel: 1,
        },
      ],
    });
  });

  it("muestra error inline con safeParse si el lote no supera BulkAssignBucketsInputSchema sin lanzar excepción", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(input: BulkAssignBucketsInput) => void>();
    const invalidIdAsset: BucketAssetItemDto = {
      assetKind: "account",
      id: "id-no-valido",
      name: "Cuenta con ID inválido",
      institution: "Banco Test",
      assetType: "checking",
      bucketKey: null,
      kidRiskLevel: null,
      valueCents: 10_000,
      shareBps: 10000,
      isEstimated: false,
    };

    render(
      <BulkAssignBucketsDrawer
        open={true}
        onOpenChange={vi.fn()}
        assets={[invalidIdAsset]}
        onSubmit={onSubmit}
      />,
    );

    const kidGroup = screen.getByRole("group", {
      name: "Nivel KID de Cuenta con ID inválido",
    });
    await user.click(within(kidGroup).getByRole("button", { name: "1" }));
    await user.click(
      screen.getByRole("button", { name: "Guardar asignaciones" }),
    );

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
