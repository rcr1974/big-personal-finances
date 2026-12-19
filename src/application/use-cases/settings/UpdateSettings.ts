import {
  createDefaultAppSettings,
  updateAppSettings,
} from "@/domain/entities/AppSettings";
import type { Clock } from "@/domain/ports/Clock";
import type { AppSettingsRepository } from "@/domain/ports/repositories";
import type {
  AppSettingsDto,
  UpdateSettingsInput,
} from "@/shared/contracts/settings.contract";
import { toAppSettingsDto } from "@/application/use-cases/settings/settings-dto.mapper";

export class UpdateSettingsUseCase {
  private readonly appSettingsRepository: Pick<
    AppSettingsRepository,
    "findByUserId" | "upsert"
  >;
  private readonly clock: Clock;

  constructor(
    appSettingsRepository: Pick<
      AppSettingsRepository,
      "findByUserId" | "upsert"
    >,
    clock: Clock,
  ) {
    this.appSettingsRepository = appSettingsRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: UpdateSettingsInput,
  ): Promise<AppSettingsDto> {
    const nowIso = this.clock.nowIso();
    const existing = await this.appSettingsRepository.findByUserId(userId);
    const base = existing ?? createDefaultAppSettings(userId, nowIso);

    const updated = updateAppSettings(base, input, nowIso);
    await this.appSettingsRepository.upsert(userId, updated);

    return toAppSettingsDto(updated);
  }
}
