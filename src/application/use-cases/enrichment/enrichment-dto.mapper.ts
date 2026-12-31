import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { InstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import {
  computeXRayCompositionOrigin,
  computeXRayHoldingsTotalWeightBps,
  type InstrumentXRaySnapshot,
} from "@/domain/entities/InstrumentXRaySnapshot";
import { DividendAnalyticsCalculator } from "@/domain/services/enrichment/DividendAnalyticsCalculator";
import {
  GetInstrumentDividendsResponseSchema,
  type GetInstrumentDividendsResponseDto,
} from "@/shared/contracts/dividends.contract";
import type {
  MarketDataScope,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import {
  GetInstrumentXRayResponseSchema,
  InstrumentXRaySnapshotDtoSchema,
  type GetInstrumentXRayResponseDto,
  type InstrumentXRaySnapshotDto,
} from "@/shared/contracts/xray.contract";

export function mapXRaySnapshotToDto(
  snapshot: InstrumentXRaySnapshot,
): InstrumentXRaySnapshotDto {
  const targetId =
    snapshot.scope === "vehicle"
      ? snapshot.vehicleId
      : snapshot.scope === "analysis"
        ? snapshot.analysisInstrumentId
        : snapshot.watchlistInstrumentId;
  const totalHoldingsWeightBps = computeXRayHoldingsTotalWeightBps(
    snapshot.topHoldings,
  );

  return parseOutputDto(InstrumentXRaySnapshotDtoSchema, {
    id: snapshot.id,
    scope: snapshot.scope,
    instrumentId: targetId,
    targetId,
    yahooTicker: snapshot.yahooTicker,
    coverageStatus: snapshot.coverageStatus,
    assetAllocation: {
      stockBps: snapshot.stockBps,
      bondBps: snapshot.bondBps,
      cashBps: snapshot.cashBps,
      otherBps: snapshot.otherBps,
    },
    assetAllocationSource: snapshot.assetAllocationSource,
    valuation: {
      peHundredths: snapshot.peHundredths,
      pbHundredths: snapshot.pbHundredths,
      peCategoryHundredths: snapshot.peCategoryHundredths,
      pbCategoryHundredths: snapshot.pbCategoryHundredths,
    },
    topHoldings: [...snapshot.topHoldings],
    sectorWeights: [...snapshot.sectorWeights],
    sectorWeightsSource: snapshot.sectorWeightsSource,
    compositionOrigin: computeXRayCompositionOrigin(snapshot),
    totalHoldingsWeightBps,
    hasWeightOverflow: totalHoldingsWeightBps > 10000,
    fetchedAt: snapshot.fetchedAt,
    updatedAt: snapshot.updatedAt,
  });
}

export function buildGetInstrumentXRayResponse(params: {
  readonly scope: XRaySnapshotScope;
  readonly instrumentId: string;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly snapshot: InstrumentXRaySnapshot | null;
}): GetInstrumentXRayResponseDto {
  return parseOutputDto(GetInstrumentXRayResponseSchema, {
    scope: params.scope,
    instrumentId: params.instrumentId,
    instrumentName: params.instrumentName,
    yahooTicker: params.yahooTicker,
    snapshot:
      params.snapshot !== null ? mapXRaySnapshotToDto(params.snapshot) : null,
  });
}

export function buildGetInstrumentDividendsResponse(params: {
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
  readonly instrumentName: string;
  readonly yahooTicker: string | null;
  readonly snapshot: InstrumentDividendSnapshot | null;
  readonly currentYear: number;
}): GetInstrumentDividendsResponseDto {
  const { snapshot, currentYear } = params;

  if (snapshot === null) {
    return parseOutputDto(GetInstrumentDividendsResponseSchema, {
      scope: params.scope,
      instrumentId: params.instrumentId,
      instrumentName: params.instrumentName,
      yahooTicker: params.yahooTicker,
      hasSnapshot: false,
      fetchedAt: null,
      fromDate: null,
      toDate: null,
      currency: null,
      isNonEurCurrency: false,
      summary: {
        lastFullYear: null,
        cagr5yBps: null,
        cagrFromYear: null,
        cagrToYear: null,
        totalPaymentsCount: 0,
        splitsCount: 0,
        firstEventYear: null,
      },
      annualRows: [],
      splits: [],
    });
  }

  const analytics = DividendAnalyticsCalculator.calculate({
    dividends: snapshot.dividends,
    splits: snapshot.splits,
    currentYear,
  });

  return parseOutputDto(GetInstrumentDividendsResponseSchema, {
    scope: params.scope,
    instrumentId: params.instrumentId,
    instrumentName: params.instrumentName,
    yahooTicker: params.yahooTicker,
    hasSnapshot: true,
    fetchedAt: snapshot.fetchedAt,
    fromDate: snapshot.fromDate,
    toDate: snapshot.toDate,
    currency: snapshot.currency,
    isNonEurCurrency: snapshot.currency !== null && snapshot.currency !== "EUR",
    summary: analytics.summary,
    annualRows: analytics.annualRows,
    splits: analytics.splits,
  });
}
