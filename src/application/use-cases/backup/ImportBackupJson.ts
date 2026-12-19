import { validateBackupPayload } from "@/application/use-cases/backup/backup-validation";
import type {
  Account,
  AnnualGoal,
  AppSettings,
  CapitalTransaction,
  MonthlyFlow,
  Valuation,
  Vehicle,
} from "@/domain/entities";
import { DEFAULT_CURRENCY } from "@/domain/entities/AppSettings";
import { ValidationError } from "@/domain/errors/DomainError";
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
  ImportBackupResponseSchema,
  type ImportBackupResponseDto,
} from "@/shared/contracts/backup.contract";

export interface ImportBackupRepositories {
  readonly accounts: Pick<AccountRepository, "deleteAllByUser" | "insertMany">;
  readonly monthlyFlows: Pick<
    MonthlyFlowRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly vehicles: Pick<VehicleRepository, "deleteAllByUser" | "insertMany">;
  readonly valuations: Pick<
    ValuationRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly transactions: Pick<
    CapitalTransactionRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly goals: Pick<AnnualGoalRepository, "deleteAllByUser" | "insertMany">;
  readonly settings: Pick<AppSettingsRepository, "upsert">;
}

export class ImportBackupJsonUseCase {
  private readonly unitOfWork: UnitOfWork<ImportBackupRepositories>;
  private readonly clock: Clock;

  constructor(unitOfWork: UnitOfWork<ImportBackupRepositories>, clock: Clock) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    rawPayload: unknown,
  ): Promise<ImportBackupResponseDto> {
    const validation = validateBackupPayload(rawPayload);

    if (!validation.ok) {
      throw new ValidationError(
        "El archivo de copia de seguridad no es válido.",
        { errors: validation.errors },
      );
    }

    const { backup, counts } = validation;
    const nowIso = this.clock.nowIso();

    const restoredSettings: AppSettings = {
      userId,
      currency: DEFAULT_CURRENCY,
      anomalyThresholdPct: backup.data.settings.anomalyThresholdPct,
      anomalyAlertsEnabled: backup.data.settings.anomalyAlertsEnabled,
      lastBackupAt: null,
      updatedAt: nowIso,
    };

    const accounts: Account[] = backup.data.accounts.map((item) => ({
      ...item,
      name: item.name.trim(),
      institution: item.institution.trim(),
      userId,
    }));
    const vehicles: Vehicle[] = backup.data.vehicles.map((item) => {
      const normalizedTicker =
        item.isinOrTicker !== null ? item.isinOrTicker.trim() : "";
      return {
        ...item,
        name: item.name.trim(),
        institution: item.institution.trim(),
        isinOrTicker:
          normalizedTicker.length > 0 ? normalizedTicker.toUpperCase() : null,
        userId,
      };
    });
    const monthlyFlows: MonthlyFlow[] = backup.data.monthlyFlows.map(
      (item) => ({
        ...item,
        userId,
      }),
    );
    const valuations: Valuation[] = backup.data.valuations.map((item) => ({
      ...item,
      userId,
    }));
    const transactions: CapitalTransaction[] = backup.data.transactions.map(
      (item) => {
        const normalizedNotes = item.notes !== null ? item.notes.trim() : "";
        return {
          ...item,
          notes: normalizedNotes.length > 0 ? normalizedNotes : null,
          userId,
        };
      },
    );
    const goals: AnnualGoal[] = backup.data.goals.map((item) => ({
      ...item,
      name: item.name.trim(),
      userId,
      scopeIds: Array.from(new Set(item.scopeIds)),
    }));

    await this.unitOfWork.run(async (repos) => {
      // Orden estricto de borrado por FKs: hijos -> padres
      await repos.transactions.deleteAllByUser(userId);
      await repos.monthlyFlows.deleteAllByUser(userId);
      await repos.valuations.deleteAllByUser(userId);
      await repos.goals.deleteAllByUser(userId);
      await repos.accounts.deleteAllByUser(userId);
      await repos.vehicles.deleteAllByUser(userId);

      // Orden estricto de inserción por FKs: padres -> hijos
      await repos.settings.upsert(userId, restoredSettings);
      await repos.accounts.insertMany(userId, accounts);
      await repos.vehicles.insertMany(userId, vehicles);
      await repos.monthlyFlows.insertMany(userId, monthlyFlows);
      await repos.valuations.insertMany(userId, valuations);
      await repos.transactions.insertMany(userId, transactions);
      await repos.goals.insertMany(userId, goals);
    });

    return ImportBackupResponseSchema.parse({
      imported: true,
      counts,
    });
  }
}
