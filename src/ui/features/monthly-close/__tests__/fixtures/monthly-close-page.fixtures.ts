import type {
  GetMonthlyCloseDraftResponseDto,
  PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";

export const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
export const VEHICLE_ID = "22222222-2222-4222-8222-222222222222";
export const TX_ID = "33333333-3333-4333-8333-333333333333";

export const SAMPLE_DRAFT: GetMonthlyCloseDraftResponseDto = {
  yearMonth: "2026-11",
  isMonthClosed: false,
  skippedMonths: ["2026-10"],
  transactions: [
    {
      id: TX_ID,
      date: "2026-11-05",
      yearMonth: "2026-11",
      type: "buy",
      sourceAccountId: ACCOUNT_ID,
      sourceAccountName: "Cuenta Nómina",
      targetAccountId: null,
      targetAccountName: null,
      sourceVehicleId: null,
      sourceVehicleName: null,
      targetVehicleId: VEHICLE_ID,
      targetVehicleName: "MSCI World ETF",
      amountCents: 100000,
      isFullLiquidation: false,
      notes: "Aportación mensual",
      createdAt: "2026-11-05T10:00:00.000Z",
    },
  ],
  accountFlows: [
    {
      accountId: ACCOUNT_ID,
      accountName: "Cuenta Nómina",
      institution: "ING",
      accountType: "checking",
      isArchived: false,
      yearMonth: "2026-11",
      openingBalanceCents: 400000,
      incomeCents: 300000,
      expenseCents: 200000,
      netCapitalMovementsCents: -100000,
      adjustmentCents: 0,
      closingBalanceCents: 400000,
      isClosed: false,
    },
  ],
  vehicleValuations: [
    {
      vehicleId: VEHICLE_ID,
      vehicleName: "MSCI World ETF",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: null,
      institution: "MyInvestor",
      isArchived: false,
      previousValueCents: 1000000,
      netVehicleFlowsInMonthCents: 100000,
      totalValueCents: 1000000,
      hasExplicitValuation: false,
      infoUnits: null,
      infoUnitPriceCents: null,
    },
  ],
};

export const EMPTY_DRAFT: GetMonthlyCloseDraftResponseDto = {
  yearMonth: "2026-11",
  isMonthClosed: false,
  skippedMonths: [],
  transactions: [],
  accountFlows: [],
  vehicleValuations: [],
};

export const SAMPLE_PREVIEW: PreviewMonthlyCloseResponseDto = {
  yearMonth: "2026-11",
  before: {
    liquidityCents: 400000,
    portfolioCents: 1000000,
    netWorthCents: 1400000,
  },
  after: {
    liquidityCents: 450000,
    portfolioCents: 1450000,
    netWorthCents: 1900000,
  },
  netWorthDeltaCents: 500000,
  netWorthDeltaRatio: 0.357143,
  monthlySavingsCents: 150000,
  savingsRateRatio: 0.428571,
  anomalies: [
    {
      code: "VEHICLE_VALUATION_ANOMALY",
      entityId: VEHICLE_ID,
      entityName: "MSCI World ETF",
      baselineCents: 1100000,
      proposedCents: 1450000,
      deviationRatio: 0.318182,
      thresholdPct: 25,
      message:
        "MSCI World ETF varió +31,8% respecto a la base esperada del mes.",
    },
  ],
};

export function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installMonthlyCloseTestPolyfills(): void {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}
