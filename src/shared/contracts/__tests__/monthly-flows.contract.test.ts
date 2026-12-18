import { describe, expect, it } from "vitest";
import {
  ChartRangeSchema,
  GetMonthlyFlowsHistoryQuerySchema,
  GetMonthlyFlowsHistoryResponseSchema,
  GetMonthlyFlowsQuerySchema,
  GetMonthlyFlowsResponseSchema,
  MonthlyFlowHistoryPointSchema,
  MonthlyFlowRowDtoSchema,
  NonNegativeFlowCentsSchema,
  RetroactiveWarningSchema,
  UpsertMonthlyFlowInputSchema,
  UpsertMonthlyFlowResponseSchema,
} from "@/shared/contracts/monthly-flows.contract";

const VALID_ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";

describe("monthly-flows.contract", () => {
  it("valida rangos de gráfica permitidos y aplica default '1y' en history query", () => {
    expect(ChartRangeSchema.parse("6m")).toBe("6m");
    expect(ChartRangeSchema.parse("1y")).toBe("1y");
    expect(ChartRangeSchema.parse("all")).toBe("all");
    expect(ChartRangeSchema.safeParse("3m").success).toBe(false);

    expect(GetMonthlyFlowsHistoryQuerySchema.parse({})).toEqual({
      range: "1y",
    });
    expect(GetMonthlyFlowsHistoryQuerySchema.parse({ range: "6m" })).toEqual({
      range: "6m",
    });
  });

  it("exige enteros no negativos para ingresos/gastos y permite ajustes negativos", () => {
    expect(NonNegativeFlowCentsSchema.parse(0)).toBe(0);
    expect(NonNegativeFlowCentsSchema.parse(250_000)).toBe(250_000);
    expect(NonNegativeFlowCentsSchema.safeParse(-1).success).toBe(false);
    expect(NonNegativeFlowCentsSchema.safeParse(12.5).success).toBe(false);

    expect(
      UpsertMonthlyFlowInputSchema.parse({
        incomeCents: 300_000,
        expenseCents: 180_000,
        adjustmentCents: -1_450,
      }),
    ).toEqual({
      incomeCents: 300_000,
      expenseCents: 180_000,
      adjustmentCents: -1_450,
    });

    expect(
      UpsertMonthlyFlowInputSchema.safeParse({
        incomeCents: -50,
        expenseCents: 0,
        adjustmentCents: 0,
      }).success,
    ).toBe(false);

    expect(
      UpsertMonthlyFlowInputSchema.safeParse({
        incomeCents: 100,
        expenseCents: -1,
        adjustmentCents: 0,
      }).success,
    ).toBe(false);
  });

  it("valida GetMonthlyFlowsQuerySchema, filas, totales y respuesta completa", () => {
    expect(GetMonthlyFlowsQuerySchema.parse({ yearMonth: "2026-11" })).toEqual({
      yearMonth: "2026-11",
    });
    expect(
      GetMonthlyFlowsQuerySchema.safeParse({ yearMonth: "2026-13" }).success,
    ).toBe(false);

    const row = MonthlyFlowRowDtoSchema.parse({
      accountId: VALID_ACCOUNT_ID,
      accountName: "Cuenta Nómina",
      institution: "ING",
      accountType: "checking",
      isArchived: false,
      yearMonth: "2026-11",
      openingBalanceCents: 100_000,
      incomeCents: 250_000,
      expenseCents: 120_000,
      netCapitalMovementsCents: -50_000,
      adjustmentCents: -500,
      closingBalanceCents: 179_500,
      isClosed: false,
    });

    const response = GetMonthlyFlowsResponseSchema.parse({
      yearMonth: "2026-11",
      rows: [row],
      totals: {
        openingBalanceCents: 100_000,
        incomeCents: 250_000,
        expenseCents: 120_000,
        netCapitalMovementsCents: -50_000,
        adjustmentCents: -500,
        closingBalanceCents: 179_500,
        netSavingsCents: 130_000,
        savingsRateRatio: 0.52,
      },
      isMonthClosed: false,
    });

    expect(response.rows).toHaveLength(1);
    expect(response.totals.netSavingsCents).toBe(130_000);
  });

  it("valida RetroactiveWarningSchema, UpsertMonthlyFlowResponseSchema e historia mensual", () => {
    const warning = RetroactiveWarningSchema.parse({
      code: "LATER_ADJUSTMENTS_AFFECTED",
      yearMonth: "2026-11",
      message: "El mes Noviembre 2026 tiene un ajuste previo.",
    });

    const upsertRes = UpsertMonthlyFlowResponseSchema.parse({
      row: {
        accountId: VALID_ACCOUNT_ID,
        accountName: "Cuenta Nómina",
        institution: "ING",
        accountType: "checking",
        isArchived: false,
        yearMonth: "2026-10",
        openingBalanceCents: 100_000,
        incomeCents: 200_000,
        expenseCents: 100_000,
        netCapitalMovementsCents: 0,
        adjustmentCents: 0,
        closingBalanceCents: 200_000,
        isClosed: true,
      },
      warnings: [warning],
    });
    expect(upsertRes.warnings).toHaveLength(1);

    const point = MonthlyFlowHistoryPointSchema.parse({
      yearMonth: "2026-11",
      incomeCents: 0,
      expenseCents: 50_000,
      netSavingsCents: -50_000,
      savingsRateRatio: null,
      isClosed: false,
    });

    const history = GetMonthlyFlowsHistoryResponseSchema.parse({
      range: "6m",
      points: [point],
    });
    expect(history.points[0]?.savingsRateRatio).toBeNull();
  });
});
