import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import { DistributionCard } from "@/ui/features/dashboard/DistributionCard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_DISTRIBUTION: GetDashboardSnapshotResponseDto["distribution"] = {
  totalPositiveAssetsCents: 14285000,
  byAssetType: [
    {
      key: "fund",
      label: "Fondos de inversión",
      amountCents: 7842000,
      shareRatio: 0.548967,
    },
    {
      key: "liquidity",
      label: "Liquidez",
      amountCents: 2431000,
      shareRatio: 0.170178,
    },
    {
      key: "etf",
      label: "ETFs",
      amountCents: 2212000,
      shareRatio: 0.154848,
    },
    {
      key: "pension_plan",
      label: "Planes de pensiones",
      amountCents: 1800000,
      shareRatio: 0.126006,
    },
  ],
  byInstitution: [
    {
      key: "MyInvestor",
      label: "MyInvestor",
      amountCents: 7842000,
      shareRatio: 0.548967,
    },
    {
      key: "ING",
      label: "ING",
      amountCents: 2431000,
      shareRatio: 0.170178,
    },
    {
      key: "Interactive Brokers",
      label: "Interactive Brokers",
      amountCents: 2212000,
      shareRatio: 0.154848,
    },
    {
      key: "Indexa Capital",
      label: "Indexa Capital",
      amountCents: 1800000,
      shareRatio: 0.126006,
    },
  ],
};

describe("DistributionCard", () => {
  it("muestra byAssetType por defecto y cambia a byInstitution en memoria sin llamadas de red", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DistributionCard distribution={SAMPLE_DISTRIBUTION} isLoading={false} />,
    );

    const byTypeButton = screen.getByRole("button", { name: "Por tipo" });
    const byInstitutionButton = screen.getByRole("button", {
      name: "Por entidad",
    });

    expect(byTypeButton).toHaveAttribute("aria-pressed", "true");
    expect(byInstitutionButton).toHaveAttribute("aria-pressed", "false");

    expect(screen.getByText("Fondos de inversión")).toBeInTheDocument();
    expect(screen.getByText("Liquidez")).toBeInTheDocument();
    expect(screen.getByText("78.420,00 €")).toHaveClass("tabular-nums");
    expect(screen.getByText("54,9%")).toHaveClass("tabular-nums");
    expect(screen.getByText("142.850,00 €")).toHaveClass("tabular-nums");
    expect(screen.queryByText("MyInvestor")).not.toBeInTheDocument();

    await user.click(byInstitutionButton);

    expect(byTypeButton).toHaveAttribute("aria-pressed", "false");
    expect(byInstitutionButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("MyInvestor")).toBeInTheDocument();
    expect(screen.getByText("Interactive Brokers")).toBeInTheDocument();
    expect(screen.getByText("Indexa Capital")).toBeInTheDocument();
    expect(screen.queryByText("Fondos de inversión")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(byTypeButton);
    expect(screen.getByText("Fondos de inversión")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("muestra skeletons en estado Loading", () => {
    render(<DistributionCard distribution={undefined} isLoading={true} />);

    expect(
      screen.getByRole("status", {
        name: "Cargando distribución patrimonial",
      }),
    ).toBeInTheDocument();
  });

  it("muestra estado vacío cuando no existen activos positivos", () => {
    render(
      <DistributionCard
        distribution={{
          totalPositiveAssetsCents: 0,
          byAssetType: [],
          byInstitution: [],
        }}
        isLoading={false}
      />,
    );

    expect(
      screen.getByText("Sin activos positivos todavía"),
    ).toBeInTheDocument();
  });
});
