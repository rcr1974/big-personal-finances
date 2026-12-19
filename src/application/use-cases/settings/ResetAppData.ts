import { createDefaultAppSettings } from "@/domain/entities/AppSettings";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  ResetAppDataResponseSchema,
  type ResetAppDataResponseDto,
} from "@/shared/contracts/settings.contract";

export interface ResetAppDataRepositories {
  readonly accounts: Pick<AccountRepository, "deleteAllByUser">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "deleteAllByUser">;
  readonly vehicles: Pick<VehicleRepository, "deleteAllByUser">;
  readonly valuations: Pick<ValuationRepository, "deleteAllByUser">;
  readonly transactions: Pick<CapitalTransactionRepository, "deleteAllByUser">;
  readonly goals: Pick<AnnualGoalRepository, "deleteAllByUser">;
  readonly settings: Pick<AppSettingsRepository, "upsert">;
}

export class ResetAppDataUseCase {
  private readonly unitOfWork: UnitOfWork<ResetAppDataRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<ResetAppDataRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<ResetAppDataResponseDto> {
    const defaultSettings = createDefaultAppSettings(
      userId,
      this.clock.nowIso(),
    );

    await this.unitOfWork.run(async (repos) => {
      // Orden estricto de borrado por FKs: hijos -> padres
      await repos.transactions.deleteAllByUser(userId);
      await repos.monthlyFlows.deleteAllByUser(userId);
      await repos.valuations.deleteAllByUser(userId);
      await repos.goals.deleteAllByUser(userId);
      await repos.accounts.deleteAllByUser(userId);
      await repos.vehicles.deleteAllByUser(userId);

      // Restablecer app_settings a valores por defecto
      await repos.settings.upsert(userId, defaultSettings);
    });

    return ResetAppDataResponseSchema.parse({ reset: true });
  }
}
