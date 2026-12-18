import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { TransactionType } from "@/shared/contracts/enums.contract";
import { TransactionTypeBadge } from "@/ui/components/TransactionTypeBadge";

afterEach(() => {
  cleanup();
});

describe("TransactionTypeBadge", () => {
  const cases: Array<{
    type: TransactionType;
    label: string;
    expectedClass: string;
  }> = [
    {
      type: "transfer",
      label: "Transferencia",
      expectedClass: "bg-surface-subtle",
    },
    {
      type: "buy",
      label: "Compra",
      expectedClass: "bg-action-soft",
    },
    {
      type: "sell",
      label: "Venta",
      expectedClass: "bg-positive-soft",
    },
    {
      type: "switch",
      label: "Traspaso",
      expectedClass: "bg-brand-soft",
    },
  ];

  it.each(cases)(
    "renderiza la etiqueta semántica «$label» con icono decorativo para tipo $type",
    ({ type, label, expectedClass }) => {
      const { container } = render(<TransactionTypeBadge type={type} />);

      const badge = screen.getByText(label).closest("span");
      expect(badge).not.toBeNull();
      expect(badge).toHaveClass(expectedClass);

      const icon = container.querySelector("svg");
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute("aria-hidden", "true");
    },
  );

  it("permite combinar clases adicionales mediante className", () => {
    render(<TransactionTypeBadge type="buy" className="opacity-60" />);

    const badge = screen.getByText("Compra").closest("span");
    expect(badge).toHaveClass("opacity-60");
  });
});
