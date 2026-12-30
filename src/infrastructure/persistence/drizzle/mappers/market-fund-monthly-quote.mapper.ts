import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { marketFundMonthlyQuotes } from "@/infrastructure/persistence/drizzle/schema";

export type MarketFundMonthlyQuoteRow =
  typeof marketFundMonthlyQuotes.$inferSelect;
export type NewMarketFundMonthlyQuoteRow =
  typeof marketFundMonthlyQuotes.$inferInsert;

export function mapRowToMarketFundMonthlyQuote(
  row: MarketFundMonthlyQuoteRow,
): MarketFundMonthlyQuote {
  return {
    id: row.id,
    userId: row.userId,
    yahooTicker: row.yahooTicker,
    yearMonth: row.yearMonth,
    lastTradingDate: row.lastTradingDate,
    closePrice: row.closePrice,
    returnBps: row.returnBps,
    isPartialMonth: row.isPartialMonth,
    updatedAt: row.updatedAt,
  };
}

export function mapMarketFundMonthlyQuoteToRow(
  userId: string,
  quote: MarketFundMonthlyQuote,
): NewMarketFundMonthlyQuoteRow {
  return {
    id: quote.id,
    userId,
    yahooTicker: quote.yahooTicker,
    yearMonth: quote.yearMonth,
    lastTradingDate: quote.lastTradingDate,
    closePrice: quote.closePrice,
    returnBps: quote.returnBps,
    isPartialMonth: quote.isPartialMonth,
    updatedAt: quote.updatedAt,
  };
}
