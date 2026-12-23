import type { WatchlistLink } from "@/domain/entities/WatchlistLink";
import type { watchlistLinks } from "@/infrastructure/persistence/drizzle/schema";

export type WatchlistLinkRow = typeof watchlistLinks.$inferSelect;
export type NewWatchlistLinkRow = typeof watchlistLinks.$inferInsert;

export function mapRowToWatchlistLink(row: WatchlistLinkRow): WatchlistLink {
  return {
    id: row.id,
    userId: row.userId,
    instrumentId: row.instrumentId,
    provider: row.provider,
    label: row.label,
    url: row.url,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export function mapWatchlistLinkToRow(
  userId: string,
  link: WatchlistLink,
): NewWatchlistLinkRow {
  return {
    id: link.id,
    userId,
    instrumentId: link.instrumentId,
    provider: link.provider,
    label: link.label,
    url: link.url,
    sortOrder: link.sortOrder,
    createdAt: link.createdAt,
  };
}
