import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { DomainError } from "@/domain/errors/DomainError";
import type {
  MarketFundMonthlyQuoteDto,
  MarketFundSheetDto,
} from "@/shared/contracts/market-fund-sheet.contract";

const FALLBACK_SYNC_ERROR_MESSAGE =
  "No se ha podido sincronizar la ficha desde Yahoo Finance en este momento.";
const MAX_SYNC_ERROR_LENGTH = 300;

export function toMarketFundSheetDto(
  sheet: MarketFundSheet,
): MarketFundSheetDto {
  const { userId: _userId, riskStats, quarterlyReturns, ...rest } = sheet;
  return {
    ...rest,
    riskStats: [...riskStats],
    quarterlyReturns: [...quarterlyReturns],
  };
}

export function toMarketFundMonthlyQuoteDto(
  quote: MarketFundMonthlyQuote,
): MarketFundMonthlyQuoteDto {
  const { userId: _userId, ...rest } = quote;
  return rest;
}

export function sanitizeSyncErrorMessage(error: unknown): string {
  if (error instanceof DomainError) {
    const cleaned = error.message
      .replace(/[\r\n\t]+/g, " ")
      .trim()
      .slice(0, MAX_SYNC_ERROR_LENGTH);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return FALLBACK_SYNC_ERROR_MESSAGE;
}
