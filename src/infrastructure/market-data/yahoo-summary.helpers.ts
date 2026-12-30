import type {
  MarketFundExtendedSummaryData,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import { mapQuoteSummaryToFundamentals } from "./yahoo-summary-fundamentals.helpers";
import { mapQuoteSummaryToPerformance } from "./yahoo-summary-performance.helpers";
import { mapQuoteSummaryToProfile } from "./yahoo-summary-profile.helpers";
import { mapQuoteSummaryToXRay } from "./yahoo-summary-xray.helpers";
import {
  QUOTE_SUMMARY_MODULES,
  validateSummarySymbol,
  type YahooQuoteSummaryCallOptions,
  type YahooQuoteSummaryModule,
  type YahooQuoteSummaryResponse,
} from "./yahoo-summary.types";

export {
  QUOTE_SUMMARY_MODULES,
  mapQuoteSummaryToFundamentals,
  mapQuoteSummaryToPerformance,
  mapQuoteSummaryToProfile,
  mapQuoteSummaryToXRay,
  validateSummarySymbol,
  type YahooQuoteSummaryCallOptions,
  type YahooQuoteSummaryModule,
  type YahooQuoteSummaryResponse,
};

export function mapQuoteSummaryToMarketSheet(
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketFundExtendedSummaryData {
  return {
    ...mapQuoteSummaryToFundamentals(raw),
    ...mapQuoteSummaryToPerformance(raw),
  };
}

export function mapQuoteSummaryResponse(
  symbol: string,
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentSummary {
  return {
    symbol,
    profile: mapQuoteSummaryToProfile(raw),
    xray: mapQuoteSummaryToXRay(raw),
    marketSheet: mapQuoteSummaryToMarketSheet(raw),
  };
}
