import type { MarketInstrumentSummary } from "@/domain/ports/MarketDataProvider";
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
  mapQuoteSummaryToProfile,
  mapQuoteSummaryToXRay,
  validateSummarySymbol,
  type YahooQuoteSummaryCallOptions,
  type YahooQuoteSummaryModule,
  type YahooQuoteSummaryResponse,
};

export function mapQuoteSummaryResponse(
  symbol: string,
  raw: YahooQuoteSummaryResponse | null | undefined,
): MarketInstrumentSummary {
  return {
    symbol,
    profile: mapQuoteSummaryToProfile(raw),
    xray: mapQuoteSummaryToXRay(raw),
  };
}
