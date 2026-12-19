import { describe, expect, it } from "vitest";
import {
  CloseAnomalyDtoSchema,
  CloseEmptyMonthInputSchema,
  CloseEmptyMonthResponseSchema,
  DraftVehicleValuationDtoSchema,
  ExecuteMonthlyCloseResponseSchema,
  GetMonthlyCloseDraftQuerySchema,
  GetMonthlyCloseDraftResponseSchema,
  MonthlyClosePayloadSchema,
  PreviewMonthlyCloseResponseSchema,
  SaveMonthlyCloseDraftResponseSchema,
} from "@/shared/contracts/monthly-close.contract";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("monthly-close.contract (Spec 07)", () => {
  it("valida GetMonthlyCloseDraftQuerySchema con yearMonth opcional", () => {
    expect(GetMonthlyCloseDraftQuerySchema.parse({})).toEqual({
      yearMonth: undefined,
    });
    expect(
      GetMonthlyCloseDraftQuerySchema.parse({ yearMonth: "2026-11" }),
    ).toEqual({
      yearMonth: "2026-11",
    });
    expect(() =>
      GetMonthlyCloseDraftQuerySchema.parse({ yearMonth: "2026-13" }),
    ).toThrow();
  });

  it("valida MonthlyClosePayloadSchema aplicando defaults null a campos informativos opcionales", () => {
    const parsed = MonthlyClosePayloadSchema.parse({
      yearMonth: "2026-11",
      flows: [
        {
          accountId: VALID_UUID_1,
          incomeCents: 250_000,
          expenseCents: 150_000,
          adjustmentCents: -500,
        },
      ],
      valuations: [
        {
          vehicleId: VALID_UUID_2,
          totalValueCents: 1_200_000,
        },
      ],
    });

    expect(parsed.valuations[0]).toEqual({
      vehicleId: VALID_UUID_2,
      totalValueCents: 1_200_000,
      infoUnits: null,
      infoUnitPriceCents: null,
    });
  });

  it("rechaza importes negativos en incomeCents, expenseCents o totalValueCents y decimales inválidos en infoUnits", () => {
    expect(() =>
      MonthlyClosePayloadSchema.parse({
        yearMonth: "2026-11",
        flows: [
          {
            accountId: VALID_UUID_1,
            incomeCents: -1,
            expenseCents: 0,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).toThrow();

    expect(() =>
      MonthlyClosePayloadSchema.parse({
        yearMonth: "2026-11",
        flows: [],
        valuations: [
          {
            vehicleId: VALID_UUID_2,
            totalValueCents: -100,
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      MonthlyClosePayloadSchema.parse({
        yearMonth: "2026-11",
        flows: [],
        valuations: [
          {
            vehicleId: VALID_UUID_2,
            totalValueCents: 100_000,
            infoUnits: "abc",
          },
        ],
      }),
    ).toThrow();
  });

  it("valida CloseAnomalyDtoSchema, DraftVehicleValuationDtoSchema y respuestas de draft/preview/save/execute/close-empty", () => {
    const anomaly = CloseAnomalyDtoSchema.parse({
      code: "VEHICLE_VALUATION_ANOMALY",
      entityId: VALID_UUID_2,
      entityName: "MSCI World",
      baselineCents: 1_000_000,
      proposedCents: 1_300_000,
      deviationRatio: 0.3,
      thresholdPct: 25,
      message: "Variación de +30,0% respecto a la base esperada.",
    });
    expect(anomaly.code).toBe("VEHICLE_VALUATION_ANOMALY");

    const draftVehicle = DraftVehicleValuationDtoSchema.parse({
      vehicleId: VALID_UUID_2,
      vehicleName: "MSCI World",
      isinOrTicker: "IE00B03HD191",
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 1_000_000,
      netVehicleFlowsInMonthCents: 200_000,
      totalValueCents: 1_200_000,
      hasExplicitValuation: false,
      infoUnits: "10.5",
      infoUnitPriceCents: 11_429,
    });
    expect(draftVehicle.hasExplicitValuation).toBe(false);
    expect(draftVehicle.isArchived).toBe(false);

    const draftResponse = GetMonthlyCloseDraftResponseSchema.parse({
      yearMonth: "2026-11",
      isMonthClosed: false,
      skippedMonths: ["2026-10"],
      transactions: [],
      accountFlows: [],
      vehicleValuations: [draftVehicle],
    });
    expect(draftResponse.skippedMonths).toEqual(["2026-10"]);

    const preview = PreviewMonthlyCloseResponseSchema.parse({
      yearMonth: "2026-11",
      before: {
        liquidityCents: 500_000,
        portfolioCents: 1_000_000,
        netWorthCents: 1_500_000,
      },
      after: {
        liquidityCents: 600_000,
        portfolioCents: 1_300_000,
        netWorthCents: 1_900_000,
      },
      netWorthDeltaCents: 400_000,
      netWorthDeltaRatio: 400_000 / 1_500_000,
      monthlySavingsCents: 100_000,
      savingsRateRatio: 0.4,
      anomalies: [anomaly],
    });
    expect(preview.anomalies).toHaveLength(1);

    expect(
      SaveMonthlyCloseDraftResponseSchema.parse({
        yearMonth: "2026-11",
        savedFlowsCount: 1,
        savedValuationsCount: 1,
      }),
    ).toEqual({
      yearMonth: "2026-11",
      savedFlowsCount: 1,
      savedValuationsCount: 1,
    });

    expect(
      ExecuteMonthlyCloseResponseSchema.parse({
        yearMonth: "2026-11",
        closedAccountsCount: 1,
        savedValuationsCount: 1,
        summary: preview,
      }).closedAccountsCount,
    ).toBe(1);

    expect(
      CloseEmptyMonthInputSchema.parse({ yearMonth: "2026-10" }),
    ).toEqual({ yearMonth: "2026-10" });

    expect(
      CloseEmptyMonthResponseSchema.parse({
        yearMonth: "2026-10",
        closedAccountsCount: 2,
        carriedValuationsCount: 1,
      }).carriedValuationsCount,
    ).toBe(1);
  });
});
