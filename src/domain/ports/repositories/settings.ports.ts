import type { AppSettings } from "@/domain/entities";

export interface AppSettingsRepository {
  findByUserId(userId: string): Promise<AppSettings | null>;
  upsert(userId: string, settings: AppSettings): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly AppSettings[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
