import {
  createDefaultAppSettings,
  DEFAULT_CURRENCY,
} from "@/domain/entities/AppSettings";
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
  BackupFileSchema,
  type BackupFileDto,
} from "@/shared/contracts/backup.contract";

export interface ExportBackupRepositories {
  readonly accounts: Pick<AccountRepository, "findAll">;
  readonly monthlyFlows: Pick<MonthlyFlowRepository, "findAll">;
  readonly vehicles: Pick<VehicleRepository, "findAll">;
  readonly valuations: Pick<ValuationRepository, "findAll">;
  readonly transactions: Pick<CapitalTransactionRepository, "findAll">;
  readonly goals: Pick<AnnualGoalRepository, "findAll">;
  readonly settings: Pick<AppSettingsRepository, "findByUserId" | "upsert">;
}

export class ExportBackupJsonUseCase {
  private readonly unitOfWork: UnitOfWork<ExportBackupRepositories>;
  private readonly clock: Clock;
  private readonly appVersion: string;

  constructor(
    unitOfWork: UnitOfWork<ExportBackupRepositories>,
    clock: Clock,
    appVersion = "1.0.0",
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
    this.appVersion = appVersion;
  }

  async execute(userId: string): Promise<BackupFileDto> {
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const [
        existingSettings,
        accounts,
        monthlyFlows,
        vehicles,
        valuations,
        transactions,
        goals,
      ] = await Promise.all([
        repos.settings.findByUserId(userId),
        repos.accounts.findAll(userId, { includeArchived: true }),
        repos.monthlyFlows.findAll(userId),
        repos.vehicles.findAll(userId, { includeArchived: true }),
        repos.valuations.findAll(userId),
        repos.transactions.findAll(userId),
        repos.goals.findAll(userId),
      ]);

      const baseSettings =
        existingSettings ?? createDefaultAppSettings(userId, nowIso);
      const updatedSettings = {
        ...baseSettings,
        currency: DEFAULT_CURRENCY,
        lastBackupAt: nowIso,
        updatedAt: nowIso,
      };

      await repos.settings.upsert(userId, updatedSettings);

      return BackupFileSchema.parse({
        schemaVersion: 1,
        exportedAt: nowIso,
        appVersion: this.appVersion,
        data: {
          settings: {
            currency: DEFAULT_CURRENCY,
            anomalyThresholdPct: updatedSettings.anomalyThresholdPct,
            anomalyAlertsEnabled: updatedSettings.anomalyAlertsEnabled,
          },
          accounts: accounts.map(({ userId: _userId, ...rest }) => rest),
          monthlyFlows: monthlyFlows.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          vehicles: vehicles.map(({ userId: _userId, ...rest }) => rest),
          valuations: valuations.map(({ userId: _userId, ...rest }) => rest),
          transactions: transactions.map(
            ({ userId: _userId, ...rest }) => rest,
          ),
          goals: goals.map(({ userId: _userId, ...rest }) => ({
            ...rest,
            scopeIds: [...rest.scopeIds],
          })),
        },
      });
    });
  }
}
