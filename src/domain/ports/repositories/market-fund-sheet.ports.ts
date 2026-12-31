import type {
  MarketFundMonthlyQuote,
  MarketFundSheet,
} from "@/domain/entities";

export interface MarketFundSheetRepository {
  findAll(userId: string): Promise<MarketFundSheet[]>;
  findByTicker(
    userId: string,
    yahooTicker: string,
  ): Promise<MarketFundSheet | null>;
  findByTickers(
    userId: string,
    yahooTickers: readonly string[],
  ): Promise<MarketFundSheet[]>;
  upsert(userId: string, sheet: MarketFundSheet): Promise<void>;
  deleteByTicker(userId: string, yahooTicker: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly MarketFundSheet[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface MarketFundMonthlyQuoteRepository {
  findAll(userId: string): Promise<MarketFundMonthlyQuote[]>;
  findByTicker(
    userId: string,
    yahooTicker: string,
  ): Promise<MarketFundMonthlyQuote[]>;
  deleteByTicker(userId: string, yahooTicker: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly MarketFundMonthlyQuote[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
  countByTicker(userId: string, yahooTicker: string): Promise<number>;
}
