import { and, asc, eq, sql } from "drizzle-orm";
import type { MarketFundMonthlyQuote } from "@/domain/entities/MarketFundMonthlyQuote";
import type { MarketFundMonthlyQuoteRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapMarketFundMonthlyQuoteToRow,
  mapRowToMarketFundMonthlyQuote,
} from "@/infrastructure/persistence/drizzle/mappers/market-fund-monthly-quote.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { marketFundMonthlyQuotes } from "@/infrastructure/persistence/drizzle/schema";

function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase();
}

export class DrizzleMarketFundMonthlyQuoteRepository
  implements MarketFundMonthlyQuoteRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<MarketFundMonthlyQuote[]> {
    const rows = await this.db
      .select()
      .from(marketFundMonthlyQuotes)
      .where(eq(marketFundMonthlyQuotes.userId, userId))
      .orderBy(
        asc(marketFundMonthlyQuotes.yahooTicker),
        asc(marketFundMonthlyQuotes.yearMonth),
      );
    return rows.map(mapRowToMarketFundMonthlyQuote);
  }

  async findByTicker(
    userId: string,
    yahooTicker: string,
  ): Promise<MarketFundMonthlyQuote[]> {
    const normalized = normalizeTicker(yahooTicker);
    const rows = await this.db
      .select()
      .from(marketFundMonthlyQuotes)
      .where(
        and(
          eq(marketFundMonthlyQuotes.userId, userId),
          eq(marketFundMonthlyQuotes.yahooTicker, normalized),
        ),
      )
      .orderBy(asc(marketFundMonthlyQuotes.yearMonth));
    return rows.map(mapRowToMarketFundMonthlyQuote);
  }

  async deleteByTicker(userId: string, yahooTicker: string): Promise<void> {
    const normalized = normalizeTicker(yahooTicker);
    await this.db
      .delete(marketFundMonthlyQuotes)
      .where(
        and(
          eq(marketFundMonthlyQuotes.userId, userId),
          eq(marketFundMonthlyQuotes.yahooTicker, normalized),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(marketFundMonthlyQuotes)
      .where(eq(marketFundMonthlyQuotes.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly MarketFundMonthlyQuote[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) =>
      mapMarketFundMonthlyQuoteToRow(userId, item),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(marketFundMonthlyQuotes).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(marketFundMonthlyQuotes)
      .where(eq(marketFundMonthlyQuotes.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }

  async countByTicker(userId: string, yahooTicker: string): Promise<number> {
    const normalized = normalizeTicker(yahooTicker);
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(marketFundMonthlyQuotes)
      .where(
        and(
          eq(marketFundMonthlyQuotes.userId, userId),
          eq(marketFundMonthlyQuotes.yahooTicker, normalized),
        ),
      );
    return Number(rows[0]?.count ?? 0);
  }
}
