import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { BucketsStatusTable } from "@/ui/features/buckets/BucketsStatusTable";
import {
  ACCOUNT_1_ID,
  SAMPLE_BUCKETS_OVERVIEW,
} from "@/ui/features/buckets/__tests__/fixtures";

afterEach(() => {
  cleanup();
});

describe("BucketsStatusTable", () => {
  it("renderiza los 4 cubos, totales en el pie y permite expandir/colapsar activos con badges de tipo y KID", async () => {
    const user = userEvent.setup();

    render(
      <BucketsStatusTable
        buckets={SAMPLE_BUCKETS_OVERVIEW.buckets}
        unassigned={SAMPLE_BUCKETS_OVERVIEW.unassigned}
        totalPositiveAssetsCents={
          SAMPLE_BUCKETS_OVERVIEW.kpis.totalPositiveAssetsCents
        }
        weightedKidHundredths={
          SAMPLE_BUCKETS_OVERVIEW.kpis.weightedKidHundredths
        }
        rebalanceRequiredCount={
          SAMPLE_BUCKETS_OVERVIEW.kpis.rebalanceRequiredCount
        }
      />,
    );

    expect(
      screen.getByText("Estado de los cubos patrimoniales"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Cubo 1: Seguridad y liquidez"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Cubo 2: Renta defensiva y generación de renta"),
    ).toBeInTheDocument();
    expect(screen.getByText("Cubo 3: Crecimiento líquido")).toBeInTheDocument();
    expect(
      screen.getByText("Cubo 4: Alternativos e ilíquidos"),
    ).toBeInTheDocument();
    expect(screen.getByText("Total patrimonio")).toBeInTheDocument();
    expect(screen.getByText("3,82 / 7")).toBeInTheDocument();
    expect(screen.getByText("2 en alerta")).toBeInTheDocument();

    // Inicialmente colapsado
    expect(screen.queryByText("Cuenta Nómina ING")).not.toBeInTheDocument();

    // Expandir Cubo 1
    const toggleBucket1 = screen.getByRole("button", {
      name: /Cubo 1: Seguridad y liquidez/i,
    });
    expect(toggleBucket1).toHaveAttribute("aria-expanded", "false");

    await user.click(toggleBucket1);
    expect(toggleBucket1).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Cuenta Nómina ING")).toBeInTheDocument();
    expect(screen.getByText("Corriente")).toBeInTheDocument();
    expect(screen.getByText("KID 0")).toBeInTheDocument();
    expect(screen.getByText("Trade Republic Remunerada")).toBeInTheDocument();
    expect(screen.getByText("Remunerada")).toBeInTheDocument();
    expect(screen.getByText("KID 1")).toBeInTheDocument();

    // Volver a colapsar
    await user.click(toggleBucket1);
    expect(toggleBucket1).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Cuenta Nómina ING")).not.toBeInTheDocument();
  });

  it("muestra la fila expandible Sin asignar cuando existen activos positivos sin cubo", async () => {
    const user = userEvent.setup();

    render(
      <BucketsStatusTable
        buckets={SAMPLE_BUCKETS_OVERVIEW.buckets}
        unassigned={{
          valueCents: 1_850_000,
          shareBps: 355,
          assetsCount: 1,
          assets: [
            {
              assetKind: "account",
              id: ACCOUNT_1_ID,
              name: "Cuenta Ahorro Sin Cubo",
              institution: "MyInvestor",
              assetType: "savings",
              bucketKey: null,
              kidRiskLevel: null,
              valueCents: 1_850_000,
              shareBps: 355,
              isEstimated: false,
            },
          ],
        }}
        totalPositiveAssetsCents={52_113_477}
        weightedKidHundredths={382}
        rebalanceRequiredCount={2}
      />,
    );

    const unassignedButton = screen.getByRole("button", {
      name: /Sin asignar/i,
    });
    expect(unassignedButton).toBeInTheDocument();

    // Con activos Sin asignar, el pie no muestra 0,00% ni 0,00 € ficticios en Desviación / Ajuste sugerido
    const footerRow = screen.getByText("Total patrimonio").closest("tr");
    expect(footerRow).not.toBeNull();
    if (footerRow !== null) {
      expect(within(footerRow).queryByText("0,00%")).not.toBeInTheDocument();
      expect(within(footerRow).queryByText("0,00 €")).not.toBeInTheDocument();
      expect(within(footerRow).getAllByText("—")).toHaveLength(3);
    }

    await user.click(unassignedButton);
    expect(screen.getByText("Cuenta Ahorro Sin Cubo")).toBeInTheDocument();
    expect(screen.getByText("Sin KID")).toBeInTheDocument();
  });
});
