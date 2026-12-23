import { and, asc, eq, sql } from "drizzle-orm";
import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type { WatchlistTagRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToWatchlistTag,
  mapWatchlistTagToRow,
} from "@/infrastructure/persistence/drizzle/mappers/watchlist-tag.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { watchlistTags } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleWatchlistTagRepository implements WatchlistTagRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<WatchlistTag[]> {
    const rows = await this.db
      .select()
      .from(watchlistTags)
      .where(eq(watchlistTags.userId, userId))
      .orderBy(
        asc(watchlistTags.instrumentId),
        asc(watchlistTags.createdAt),
        asc(watchlistTags.normalizedTag),
        asc(watchlistTags.id),
      );

    return rows.map(mapRowToWatchlistTag);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistTag[]> {
    const rows = await this.db
      .select()
      .from(watchlistTags)
      .where(
        and(
          eq(watchlistTags.userId, userId),
          eq(watchlistTags.instrumentId, instrumentId),
        ),
      )
      .orderBy(
        asc(watchlistTags.createdAt),
        asc(watchlistTags.normalizedTag),
        asc(watchlistTags.id),
      );

    return rows.map(mapRowToWatchlistTag);
  }

  async replaceForInstrument(
    userId: string,
    instrumentId: string,
    tags: readonly WatchlistTag[],
  ): Promise<void> {
    await this.deleteByInstrument(userId, instrumentId);
    await this.insertMany(userId, tags);
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(watchlistTags)
      .where(
        and(
          eq(watchlistTags.userId, userId),
          eq(watchlistTags.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(watchlistTags)
      .where(eq(watchlistTags.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly WatchlistTag[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((tag) => mapWatchlistTagToRow(userId, tag));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(watchlistTags).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(watchlistTags)
      .where(eq(watchlistTags.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
