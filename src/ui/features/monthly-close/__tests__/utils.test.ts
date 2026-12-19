import { describe, expect, it } from "vitest";
import type { MonthlyFlowRowDto } from "@/shared/contracts/monthly-flows.contract";
import {
  computeDraftFlowRowPreview,
  sumDraftCents,
} from "@/ui/features/monthly-close/utils";

const SAMPLE_ROW: MonthlyFlowRowDto = {
  accountId: "11111111-1111-4111-8111-111111111111",
  accountName: "Cuenta Nómina",
  institution: "ING",
  accountType: "checking",
  isArchived: false,
  yearMonth: "2026-11",
  openingBalanceCents: 400_000,
  incomeCents: 300_000,
  expenseCents: 200_000,
  netCapitalMovementsCents: -50_000,
  adjustmentCents: 0,
  closingBalanceCents: 450_000,
  isClosed: false,
};

describe("monthly-close utils", () => {
  it("calcula el saldo en vivo de un borrador de cuenta en céntimos enteros exactos", () => {
    const withoutOverride = computeDraftFlowRowPreview(SAMPLE_ROW, undefined);
    expect(withoutOverride).toEqual({
      row: SAMPLE_ROW,
      incomeCents: 300_000,
      expenseCents: 200_000,
      adjustmentCents: 0,
      baseBalanceCents: 450_000,
      closingBalanceCents: 450_000,
    });

    const withOverride = computeDraftFlowRowPreview(SAMPLE_ROW, {
      incomeCents: 350_000,
      expenseCents: 180_000,
      adjustmentCents: -450,
    });
    expect(withOverride.baseBalanceCents).toBe(520_000);
    expect(withOverride.closingBalanceCents).toBe(519_550);
  });

  it("suma colecciones de céntimos enteros sin coma flotante", () => {
    expect(sumDraftCents([])).toBe(0);
    expect(sumDraftCents([450_000, -50_000, 12_345])).toBe(412_345);
  });
});
