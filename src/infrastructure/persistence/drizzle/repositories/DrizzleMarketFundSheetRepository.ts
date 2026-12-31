import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import type { MarketFundSheetRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapMarketFundSheetToRow,
  mapRowToMarketFundSheet,
} from "@/infrastructure/persistence/drizzle/mappers/market-fund-sheet.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { marketFundSheets } from "@/infrastructure/persistence/drizzle/schema";

function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase();
}

export class DrizzleMarketFundSheetRepository
  implements MarketFundSheetRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<MarketFundSheet[]> {
    const rows = await this.db
      .select()
      .from(marketFundSheets)
      .where(eq(marketFundSheets.userId, userId))
      .orderBy(asc(marketFundSheets.yahooTicker));
    return rows.map(mapRowToMarketFundSheet);
  }

  async findByTicker(
    userId: string,
    yahooTicker: string,
  ): Promise<MarketFundSheet | null> {
    const normalized = normalizeTicker(yahooTicker);
    const rows = await this.db
      .select()
      .from(marketFundSheets)
      .where(
        and(
          eq(marketFundSheets.userId, userId),
          eq(marketFundSheets.yahooTicker, normalized),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToMarketFundSheet(row) : null;
  }

  async findByTickers(
    userId: string,
    yahooTickers: readonly string[],
  ): Promise<MarketFundSheet[]> {
    const uniqueTickers = [
      ...new Set(yahooTickers.map(normalizeTicker).filter((t) => t.length > 0)),
    ];
    if (uniqueTickers.length === 0) {
      return [];
    }

    const found: MarketFundSheet[] = [];
    for (const batch of chunkArray(uniqueTickers)) {
      const rows = await this.db
        .select()
        .from(marketFundSheets)
        .where(
          and(
            eq(marketFundSheets.userId, userId),
            inArray(marketFundSheets.yahooTicker, batch),
          ),
        )
        .orderBy(asc(marketFundSheets.yahooTicker));
      for (const row of rows) {
        found.push(mapRowToMarketFundSheet(row));
      }
    }
    return found;
  }

  async upsert(userId: string, sheet: MarketFundSheet): Promise<void> {
    const row = mapMarketFundSheetToRow(userId, sheet);
    const { id: _id, userId: _userId, yahooTicker: _ticker, ...updatable } = row;

    await this.db
      .insert(marketFundSheets)
      .values(row)
      .onConflictDoUpdate({
        target: [marketFundSheets.userId, marketFundSheets.yahooTicker],
        set: updatable,
      });
  }

  async deleteByTicker(userId: string, yahooTicker: string): Promise<void> {
    const normalized = normalizeTicker(yahooTicker);
    await this.db
      .delete(marketFundSheets)
      .where(
        and(
          eq(marketFundSheets.userId, userId),
          eq(marketFundSheets.yahooTicker, normalized),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(marketFundSheets)
      .where(eq(marketFundSheets.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly MarketFundSheet[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) => mapMarketFundSheetToRow(userId, item));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(marketFundSheets).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(marketFundSheets)
      .where(eq(marketFundSheets.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
