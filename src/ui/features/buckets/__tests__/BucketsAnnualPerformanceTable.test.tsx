import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BucketsAnnualPerformanceTable } from "@/ui/features/buckets/BucketsAnnualPerformanceTable";
import { SAMPLE_BUCKETS_OVERVIEW } from "@/ui/features/buckets/__tests__/fixtures";

afterEach(() => {
  cleanup();
});

describe("BucketsAnnualPerformanceTable", () => {
  it("renderiza fila YTD con pill azul, histórico anual, porcentajes con sublínea en EUR y N/D", () => {
    render(
      <BucketsAnnualPerformanceTable
        rows={SAMPLE_BUCKETS_OVERVIEW.annualPerformance}
      />,
    );

    expect(screen.getByText("Rentabilidad anual por cubo")).toBeInTheDocument();
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByText("YTD")).toBeInTheDocument();
    expect(screen.getByText("2024")).toBeInTheDocument();
    expect(screen.getByText("2023")).toBeInTheDocument();

    expect(screen.getByText("+8,42%")).toBeInTheDocument();
    expect(screen.getByText("+38.120,00 €")).toBeInTheDocument();
    expect(screen.getByText("-2,80%")).toBeInTheDocument();
    expect(screen.getByText("-480,00 €")).toBeInTheDocument();
    expect(screen.getByText("N/D")).toBeInTheDocument();
  });
});
