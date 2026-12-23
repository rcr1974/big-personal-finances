import { and, asc, eq, sql } from "drizzle-orm";
import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { WatchlistLinkRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToWatchlistLink,
  mapWatchlistLinkToRow,
} from "@/infrastructure/persistence/drizzle/mappers/watchlist-link.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { watchlistLinks } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleWatchlistLinkRepository implements WatchlistLinkRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<WatchlistLink[]> {
    const rows = await this.db
      .select()
      .from(watchlistLinks)
      .where(eq(watchlistLinks.userId, userId))
      .orderBy(
        asc(watchlistLinks.instrumentId),
        asc(watchlistLinks.sortOrder),
        asc(watchlistLinks.id),
      );

    return rows.map(mapRowToWatchlistLink);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistLink[]> {
    const rows = await this.db
      .select()
      .from(watchlistLinks)
      .where(
        and(
          eq(watchlistLinks.userId, userId),
          eq(watchlistLinks.instrumentId, instrumentId),
        ),
      )
      .orderBy(asc(watchlistLinks.sortOrder), asc(watchlistLinks.id));

    return rows.map(mapRowToWatchlistLink);
  }

  async replaceForInstrument(
    userId: string,
    instrumentId: string,
    links: readonly WatchlistLink[],
  ): Promise<void> {
    await this.deleteByInstrument(userId, instrumentId);
    await this.insertMany(userId, links);
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(watchlistLinks)
      .where(
        and(
          eq(watchlistLinks.userId, userId),
          eq(watchlistLinks.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(watchlistLinks)
      .where(eq(watchlistLinks.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly WatchlistLink[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((link) => mapWatchlistLinkToRow(userId, link));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(watchlistLinks).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(watchlistLinks)
      .where(eq(watchlistLinks.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
