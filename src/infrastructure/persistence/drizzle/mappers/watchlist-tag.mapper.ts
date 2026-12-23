import type { WatchlistTag } from "@/domain/entities/WatchlistTag";
import type { watchlistTags } from "@/infrastructure/persistence/drizzle/schema";

export type WatchlistTagRow = typeof watchlistTags.$inferSelect;
export type NewWatchlistTagRow = typeof watchlistTags.$inferInsert;

export function mapRowToWatchlistTag(row: WatchlistTagRow): WatchlistTag {
  return {
    id: row.id,
    userId: row.userId,
    instrumentId: row.instrumentId,
    tag: row.tag,
    normalizedTag: row.normalizedTag,
    createdAt: row.createdAt,
  };
}

export function mapWatchlistTagToRow(
  userId: string,
  tag: WatchlistTag,
): NewWatchlistTagRow {
  return {
    id: tag.id,
    userId,
    instrumentId: tag.instrumentId,
    tag: tag.tag,
    normalizedTag: tag.normalizedTag,
    createdAt: tag.createdAt,
  };
}
