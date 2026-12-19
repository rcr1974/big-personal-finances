import { eq, sql } from "drizzle-orm";
import type { AppSettings } from "@/domain/entities/AppSettings";
import type { AppSettingsRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapAppSettingsToRow,
  mapRowToAppSettings,
} from "@/infrastructure/persistence/drizzle/mappers/settings.mapper";
import { appSettings } from "@/infrastructure/persistence/drizzle/schema";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";

export class DrizzleAppSettingsRepository implements AppSettingsRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findByUserId(userId: string): Promise<AppSettings | null> {
    const rows = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.userId, userId))
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToAppSettings(row) : null;
  }

  async upsert(userId: string, settings: AppSettings): Promise<void> {
    await this.db
      .insert(appSettings)
      .values(mapAppSettingsToRow(userId, settings))
      .onConflictDoUpdate({
        target: [appSettings.userId],
        set: {
          currency: settings.currency,
          anomalyThresholdPct: settings.anomalyThresholdPct,
          anomalyAlertsEnabled: settings.anomalyAlertsEnabled,
          lastBackupAt: settings.lastBackupAt,
          updatedAt: settings.updatedAt,
        },
      });
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(appSettings).where(eq(appSettings.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly AppSettings[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((settings) => mapAppSettingsToRow(userId, settings));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(appSettings).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(appSettings)
      .where(eq(appSettings.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
