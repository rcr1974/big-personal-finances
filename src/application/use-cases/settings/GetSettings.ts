import { createDefaultAppSettings } from "@/domain/entities/AppSettings";
import type { Clock } from "@/domain/ports/Clock";
import type { AppSettingsRepository } from "@/domain/ports/repositories";
import type { AppSettingsDto } from "@/shared/contracts/settings.contract";
import { toAppSettingsDto } from "@/application/use-cases/settings/settings-dto.mapper";

export class GetSettingsUseCase {
  private readonly appSettingsRepository: Pick<
    AppSettingsRepository,
    "findByUserId"
  >;
  private readonly clock: Clock;

  constructor(
    appSettingsRepository: Pick<AppSettingsRepository, "findByUserId">,
    clock: Clock,
  ) {
    this.appSettingsRepository = appSettingsRepository;
    this.clock = clock;
  }

  async execute(userId: string): Promise<AppSettingsDto> {
    const existing = await this.appSettingsRepository.findByUserId(userId);
    const settings =
      existing ?? createDefaultAppSettings(userId, this.clock.nowIso());
    return toAppSettingsDto(settings);
  }
}
