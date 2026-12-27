import { ValidationError } from "@/domain/errors/DomainError";
import type {
  MarketDailyQuote,
  MarketDailySeries,
} from "@/domain/ports/MarketDataProvider";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import type { MonthlyCloseSuggestionExclusionReason } from "@/shared/contracts/enums.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import type {
  ExcludedMonthlyCloseSuggestionDto,
  SuggestedMonthlyCloseValuationDto,
  SuggestMonthlyCloseValuationsResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  calculateSuggestedValuationExact,
  hasPositiveInfoUnits,
  type CalculatedSuggestedValuation,
} from "./monthly-close-valuation-math";

export type { CalculatedSuggestedValuation };

export interface MonthlyCloseVehicleCandidate {
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly institution: string;
  readonly yahooTicker: string | null;
  readonly infoUnits: string | null;
  readonly previousValueCents: number;
}

export interface FetchableVehicleCandidate {
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly institution: string;
  readonly yahooTicker: string;
  readonly infoUnits: string;
  readonly previousValueCents: number;
}

export type VehicleTickerFetchOutcome =
  | { readonly ok: true; readonly series: MarketDailySeries }
  | { readonly ok: false; readonly errorMessage: string };

export interface PartitionedVehiclesResult {
  readonly fetchCandidates: readonly FetchableVehicleCandidate[];
  readonly immediateExclusions: readonly ExcludedMonthlyCloseSuggestionDto[];
  readonly uniqueTickers: readonly string[];
}

export interface BuildMonthlyCloseSuggestionsParams {
  readonly yearMonth: string;
  readonly isPartialMonth: boolean;
  readonly fromDate: string;
  readonly toDate: string;
  readonly vehicles: readonly MonthlyCloseVehicleCandidate[];
  readonly outcomesByTicker: ReadonlyMap<string, VehicleTickerFetchOutcome>;
}

type PreFetchClassification =
  | { readonly kind: "fetchable"; readonly candidate: FetchableVehicleCandidate }
  | {
      readonly kind: "excluded";
      readonly item: ExcludedMonthlyCloseSuggestionDto;
    };

function buildExcludedItem(params: {
  readonly vehicle: MonthlyCloseVehicleCandidate;
  readonly yahooTicker: string | null;
  readonly currency: string | null;
  readonly reason: MonthlyCloseSuggestionExclusionReason;
  readonly message: string;
}): ExcludedMonthlyCloseSuggestionDto {
  return {
    vehicleId: params.vehicle.vehicleId,
    vehicleName: params.vehicle.vehicleName,
    institution: params.vehicle.institution,
    yahooTicker: params.yahooTicker,
    currency: params.currency,
    reason: params.reason,
    message: params.message,
  };
}

function normalizeTicker(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

function findLatestQuoteInWindow(
  quotes: readonly MarketDailyQuote[],
  fromDate: string,
  toDate: string,
): MarketDailyQuote | null {
  let latest: MarketDailyQuote | null = null;
  for (const quote of quotes) {
    if (quote.date < fromDate || quote.date > toDate) {
      continue;
    }
    if (!ClosePriceTextSchema.safeParse(quote.closePrice).success) {
      continue;
    }
    if (latest === null || quote.date > latest.date) {
      latest = quote;
    }
  }
  return latest;
}

function classifyVehiclePreFetch(
  vehicle: MonthlyCloseVehicleCandidate,
): PreFetchClassification {
  const yahooTicker = normalizeTicker(vehicle.yahooTicker);
  if (yahooTicker === null) {
    return {
      kind: "excluded",
      item: buildExcludedItem({
        vehicle,
        yahooTicker: null,
        currency: null,
        reason: "missing_yahoo_ticker",
        message: "Sin ticker Yahoo",
      }),
    };
  }

  if (vehicle.infoUnits === null || !hasPositiveInfoUnits(vehicle.infoUnits)) {
    return {
      kind: "excluded",
      item: buildExcludedItem({
        vehicle,
        yahooTicker,
        currency: null,
        reason: "missing_info_units",
        message: "Sin participaciones registradas",
      }),
    };
  }

  return {
    kind: "fetchable",
    candidate: {
      vehicleId: vehicle.vehicleId,
      vehicleName: vehicle.vehicleName,
      institution: vehicle.institution,
      yahooTicker,
      infoUnits: vehicle.infoUnits.trim(),
      previousValueCents: vehicle.previousValueCents,
    },
  };
}

function buildSuggestedItem(
  vehicle: FetchableVehicleCandidate,
  latestQuote: MarketDailyQuote,
): SuggestedMonthlyCloseValuationDto {
  const calculated = calculateSuggestedValuationExact({
    infoUnits: vehicle.infoUnits,
    closePrice: latestQuote.closePrice,
    previousValueCents: vehicle.previousValueCents,
  });

  return {
    vehicleId: vehicle.vehicleId,
    vehicleName: vehicle.vehicleName,
    institution: vehicle.institution,
    yahooTicker: vehicle.yahooTicker,
    currency: "EUR",
    lastTradingDate: latestQuote.date,
    infoUnits: vehicle.infoUnits,
    closePrice: latestQuote.closePrice,
    suggestedUnitPriceCents: calculated.suggestedUnitPriceCents,
    suggestedTotalValueCents: calculated.suggestedTotalValueCents,
    previousValueCents: vehicle.previousValueCents,
    deltaVsPreviousBps: calculated.deltaVsPreviousBps,
  };
}

function evaluateVehicleOutcome(params: {
  readonly vehicle: FetchableVehicleCandidate;
  readonly outcome: VehicleTickerFetchOutcome | undefined;
  readonly fromDate: string;
  readonly toDate: string;
}):
  | {
      readonly kind: "suggestion";
      readonly item: SuggestedMonthlyCloseValuationDto;
    }
  | {
      readonly kind: "excluded";
      readonly item: ExcludedMonthlyCloseSuggestionDto;
    } {
  const { vehicle, outcome, fromDate, toDate } = params;

  if (outcome === undefined || !outcome.ok) {
    return {
      kind: "excluded",
      item: buildExcludedItem({
        vehicle,
        yahooTicker: vehicle.yahooTicker,
        currency: null,
        reason: "provider_error",
        message:
          outcome?.errorMessage ??
          "No se ha podido consultar este ticker en Yahoo Finance.",
      }),
    };
  }

  const rawCurrency = outcome.series.meta.currency?.trim().toUpperCase() ?? "";
  const currency = rawCurrency.length > 0 ? rawCurrency : null;
  if (currency !== "EUR") {
    return {
      kind: "excluded",
      item: buildExcludedItem({
        vehicle,
        yahooTicker: vehicle.yahooTicker,
        currency,
        reason: "non_eur_currency",
        message:
          currency !== null
            ? `Excluido: cotiza en ${currency}`
            : "Excluido: divisa no especificada (se requiere EUR)",
      }),
    };
  }

  const latestQuote = findLatestQuoteInWindow(
    outcome.series.quotes,
    fromDate,
    toDate,
  );
  if (latestQuote === null) {
    return {
      kind: "excluded",
      item: buildExcludedItem({
        vehicle,
        yahooTicker: vehicle.yahooTicker,
        currency: "EUR",
        reason: "no_market_data",
        message: "Sin cotización en el mes",
      }),
    };
  }

  try {
    const item = buildSuggestedItem(vehicle, latestQuote);
    if (
      item.suggestedUnitPriceCents > MAX_SAFE_CENTS ||
      item.suggestedTotalValueCents > MAX_SAFE_CENTS
    ) {
      throw new ValidationError(
        "El importe calculado supera el límite numérico permitido.",
      );
    }
    return { kind: "suggestion", item };
  } catch (error) {
    if (error instanceof ValidationError) {
      return {
        kind: "excluded",
        item: buildExcludedItem({
          vehicle,
          yahooTicker: vehicle.yahooTicker,
          currency: "EUR",
          reason: "provider_error",
          message:
            "No se pudo calcular la valoración sugerida porque el importe supera el límite numérico permitido.",
        }),
      };
    }
    throw error;
  }
}

export const MonthlyCloseValuationSuggester = {
  calculateValuation: calculateSuggestedValuationExact,

  partitionVehicles(
    vehicles: readonly MonthlyCloseVehicleCandidate[],
  ): PartitionedVehiclesResult {
    const fetchCandidates: FetchableVehicleCandidate[] = [];
    const immediateExclusions: ExcludedMonthlyCloseSuggestionDto[] = [];
    const seenTickers = new Set<string>();
    const uniqueTickers: string[] = [];

    for (const vehicle of vehicles) {
      const classified = classifyVehiclePreFetch(vehicle);
      if (classified.kind === "excluded") {
        immediateExclusions.push(classified.item);
        continue;
      }

      fetchCandidates.push(classified.candidate);
      if (!seenTickers.has(classified.candidate.yahooTicker)) {
        seenTickers.add(classified.candidate.yahooTicker);
        uniqueTickers.push(classified.candidate.yahooTicker);
      }
    }

    return { fetchCandidates, immediateExclusions, uniqueTickers };
  },

  buildResponse(
    params: BuildMonthlyCloseSuggestionsParams,
  ): SuggestMonthlyCloseValuationsResponseDto {
    const suggestions: SuggestedMonthlyCloseValuationDto[] = [];
    const excluded: ExcludedMonthlyCloseSuggestionDto[] = [];

    for (const vehicle of params.vehicles) {
      const classified = classifyVehiclePreFetch(vehicle);
      if (classified.kind === "excluded") {
        excluded.push(classified.item);
        continue;
      }

      const evaluated = evaluateVehicleOutcome({
        vehicle: classified.candidate,
        outcome: params.outcomesByTicker.get(classified.candidate.yahooTicker),
        fromDate: params.fromDate,
        toDate: params.toDate,
      });

      if (evaluated.kind === "suggestion") {
        suggestions.push(evaluated.item);
      } else {
        excluded.push(evaluated.item);
      }
    }

    return {
      yearMonth: params.yearMonth,
      isPartialMonth: params.isPartialMonth,
      priceMode: "raw",
      eligibleCount: suggestions.length,
      excludedCount: excluded.length,
      suggestions,
      excluded,
    };
  },
};
