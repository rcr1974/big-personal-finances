import type {
  GetPortfolioOverviewResponseDto,
  GetVehicleDetailResponseDto,
  PortfolioPositionDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type { GetInstrumentXRayResponseDto } from "@/shared/contracts/xray.contract";

export const VEHICLE_ID = "11111111-1111-4111-8111-111111111111";
export const ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";

export const FUND_VEHICLE: VehicleDto = {
  id: VEHICLE_ID,
  name: "Fidelity MSCI World Index Fund",
  isinOrTicker: "IE00BYX5NX33",
  yahooTicker: null,
  type: "fund",
  institution: "MyInvestor",
  initialValueCents: 3850000,
  currentValueCents: 4622000,
  startMonth: "2025-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: null,
  createdAt: "2025-01-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

export const DETAIL_SAMPLE_VEHICLE: VehicleDto = {
  ...FUND_VEHICLE,
  yahooTicker: "0P000185P2.F",
  initialValueCents: 3000000,
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  infoUpdatedAt: "2026-11-30T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

export const ETF_VEHICLE: VehicleDto = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Vanguard S&P 500 UCITS ETF",
  isinOrTicker: "IE00B3XXRP09",
  yahooTicker: null,
  type: "etf",
  institution: "Interactive Brokers",
  initialValueCents: 2640000,
  currentValueCents: 3210000,
  startMonth: "2025-06",
  infoUnits: "312.5",
  infoUnitPriceCents: 10272,
  infoUpdatedAt: "2026-11-01T10:00:00.000Z",
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2025-06-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

export const ZERO_VALUE_VEHICLE: VehicleDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Plan Pensiones Liquidado",
  isinOrTicker: "DGSFP N5138",
  yahooTicker: null,
  type: "pension_plan",
  institution: "Indexa Capital",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-01",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: false,
  archivedAt: null,
  createdAt: "2024-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
};

export const ARCHIVED_VEHICLE: VehicleDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Acción Histórica",
  isinOrTicker: "NL0010273215",
  yahooTicker: null,
  type: "stock",
  institution: "Interactive Brokers",
  initialValueCents: 0,
  currentValueCents: 0,
  startMonth: "2024-03",
  infoUnits: null,
  infoUnitPriceCents: null,
  infoUpdatedAt: null,
  bucketKey: null,
  kidRiskLevel: null,
  hasHistory: true,
  archivedAt: "2026-02-15T12:00:00.000Z",
  createdAt: "2024-03-01T10:00:00.000Z",
  updatedAt: "2026-02-15T12:00:00.000Z",
};

export const FUND_POSITION: PortfolioPositionDto = {
  vehicle: FUND_VEHICLE,
  currentValueCents: 4622000,
  netContributedCents: 3850000,
  gainLossCents: 772000,
  gainLossRatio: 0.200519,
  weightRatio: 0.590143,
  isEstimated: false,
  lastValuationMonth: "2026-11",
};

export const ETF_POSITION: PortfolioPositionDto = {
  vehicle: ETF_VEHICLE,
  currentValueCents: 3210000,
  netContributedCents: 2640000,
  gainLossCents: 570000,
  gainLossRatio: 0.215909,
  weightRatio: 0.409857,
  isEstimated: true,
  lastValuationMonth: "2026-10",
};

export const ZERO_POSITION: PortfolioPositionDto = {
  vehicle: ZERO_VALUE_VEHICLE,
  currentValueCents: 0,
  netContributedCents: 0,
  gainLossCents: 0,
  gainLossRatio: null,
  weightRatio: 0,
  isEstimated: false,
  lastValuationMonth: "2026-11",
};

export const ARCHIVED_POSITION: PortfolioPositionDto = {
  vehicle: ARCHIVED_VEHICLE,
  currentValueCents: 0,
  netContributedCents: 0,
  gainLossCents: 0,
  gainLossRatio: null,
  weightRatio: 0,
  isEstimated: false,
  lastValuationMonth: "2026-02",
};

export const VALUATION_NOV: ValuationDto = {
  id: "33333333-3333-4333-8333-333333333333",
  vehicleId: VEHICLE_ID,
  yearMonth: "2026-11",
  totalValueCents: 4622000,
  infoUnits: "312.5",
  infoUnitPriceCents: 14790,
  monthlyChangeCents: 122000,
  monthlyChangeRatio: 0.027111,
  updatedAt: "2026-11-30T10:00:00.000Z",
};

export const SAMPLE_TX: TransactionDto = {
  id: "44444444-4444-4444-8444-444444444444",
  date: "2026-10-15",
  yearMonth: "2026-10",
  type: "buy",
  sourceAccountId: ACCOUNT_ID,
  sourceAccountName: "Cuenta Nómina",
  targetAccountId: null,
  targetAccountName: null,
  sourceVehicleId: null,
  sourceVehicleName: null,
  targetVehicleId: VEHICLE_ID,
  targetVehicleName: DETAIL_SAMPLE_VEHICLE.name,
  amountCents: 850000,
  isFullLiquidation: false,
  notes: "Aportación mensual",
  createdAt: "2026-10-15T10:00:00.000Z",
};

export function buildPortfolioOverview(
  positions: PortfolioPositionDto[],
  overrides?: Partial<GetPortfolioOverviewResponseDto>,
): GetPortfolioOverviewResponseDto {
  return {
    asOfMonth: "2026-11",
    range: "1y",
    kpis: {
      totalValueCents: 7832000,
      netContributedCents: 6490000,
      gainLossCents: 1342000,
      gainLossRatio: 0.20678,
      hasEstimatedPositions: positions.some((p) => p.isEstimated),
    },
    positions,
    portfolioHistory: [
      {
        yearMonth: "2026-10",
        totalValueCents: 7400000,
        netContributedCents: 6490000,
        gainLossCents: 910000,
        gainLossRatio: 0.140216,
        isEstimated: false,
      },
      {
        yearMonth: "2026-11",
        totalValueCents: 7832000,
        netContributedCents: 6490000,
        gainLossCents: 1342000,
        gainLossRatio: 0.20678,
        isEstimated: true,
      },
    ],
    ...overrides,
  };
}

export function buildVehicleDetail(
  overrides?: Partial<GetVehicleDetailResponseDto>,
): GetVehicleDetailResponseDto {
  return {
    asOfMonth: "2026-11",
    range: "1y",
    position: {
      vehicle: DETAIL_SAMPLE_VEHICLE,
      currentValueCents: 4622000,
      netContributedCents: 3850000,
      gainLossCents: 772000,
      gainLossRatio: 0.200519,
      weightRatio: 0.59,
      isEstimated: false,
      lastValuationMonth: "2026-11",
    },
    vehicleHistory: [
      {
        yearMonth: "2026-10",
        totalValueCents: 4500000,
        netContributedCents: 3850000,
        gainLossCents: 650000,
        gainLossRatio: 0.168831,
        isEstimated: false,
        monthlyChangeCents: null,
      },
      {
        yearMonth: "2026-11",
        totalValueCents: 4622000,
        netContributedCents: 3850000,
        gainLossCents: 772000,
        gainLossRatio: 0.200519,
        isEstimated: false,
        monthlyChangeCents: 122000,
      },
    ],
    valuations: [VALUATION_NOV],
    transactions: [SAMPLE_TX],
    ...overrides,
  };
}

export function buildEmptyVehicleXRayResponse(): GetInstrumentXRayResponseDto {
  return {
    scope: "vehicle",
    instrumentId: VEHICLE_ID,
    instrumentName: DETAIL_SAMPLE_VEHICLE.name,
    yahooTicker: DETAIL_SAMPLE_VEHICLE.yahooTicker,
    snapshot: null,
  };
}

export function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
