import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { AppSettings } from "@/domain/entities/AppSettings";
import {
  AppSettingsDtoSchema,
  type AppSettingsDto,
} from "@/shared/contracts/settings.contract";

export function toAppSettingsDto(settings: AppSettings): AppSettingsDto {
  return parseOutputDto(AppSettingsDtoSchema, {
    currency: "EUR",
    anomalyThresholdPct: settings.anomalyThresholdPct,
    anomalyAlertsEnabled: settings.anomalyAlertsEnabled,
    lastBackupAt: settings.lastBackupAt,
    updatedAt: settings.updatedAt,
  });
}
