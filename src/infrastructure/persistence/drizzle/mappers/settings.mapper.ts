import type { AppSettings } from "@/domain/entities/AppSettings";
import type { appSettings } from "@/infrastructure/persistence/drizzle/schema";

export type AppSettingsRow = typeof appSettings.$inferSelect;
export type NewAppSettingsRow = typeof appSettings.$inferInsert;

export function mapRowToAppSettings(row: AppSettingsRow): AppSettings {
  return {
    userId: row.userId,
    currency: row.currency,
    anomalyThresholdPct: row.anomalyThresholdPct,
    anomalyAlertsEnabled: row.anomalyAlertsEnabled,
    lastBackupAt: row.lastBackupAt,
    updatedAt: row.updatedAt,
  };
}

export function mapAppSettingsToRow(
  userId: string,
  settings: AppSettings,
): NewAppSettingsRow {
  return {
    userId,
    currency: settings.currency,
    anomalyThresholdPct: settings.anomalyThresholdPct,
    anomalyAlertsEnabled: settings.anomalyAlertsEnabled,
    lastBackupAt: settings.lastBackupAt,
    updatedAt: settings.updatedAt,
  };
}
