import { validateBackupPayload } from "@/application/use-cases/backup/backup-validation";
import type {
  Account,
  AnalysisInstrument,
  AnnualGoal,
  AppSettings,
  BucketTarget,
  CapitalTransaction,
  InstrumentAnnualReturn,
  InstrumentMonthlyReturn,
  MonthlyFlow,
  Valuation,
  Vehicle,
  WatchlistAnnualReturn,
  WatchlistInstrument,
  WatchlistLink,
  WatchlistMonthlyReturn,
  WatchlistTag,
} from "@/domain/entities";
import { DEFAULT_CURRENCY } from "@/domain/entities/AppSettings";
import { sortBucketTargetsCanonical } from "@/domain/entities/BucketTarget";
import { normalizeWatchlistTag } from "@/domain/entities/WatchlistTag";
import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnalysisInstrumentRepository,
  AnnualGoalRepository,
  AppSettingsRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
  WatchlistLinkRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  DefaultBenchmarkSeed,
  MSCI_WORLD_BENCHMARK_KEY,
} from "@/domain/services/DefaultBenchmarkSeed";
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
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistInstruments: Pick<
    WatchlistInstrumentRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistLinks: Pick<
    WatchlistLinkRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistTags: Pick<
    WatchlistTagRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistAnnualReturns: Pick<
    WatchlistAnnualReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly watchlistMonthlyReturns: Pick<
    WatchlistMonthlyReturnRepository,
    "deleteAllByUser" | "insertMany"
  >;
  readonly bucketTargets: Pick<
    BucketTargetRepository,
    "deleteAllByUser" | "insertMany"
  >;
}

function normalizeOptionalTrimmed(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalUppercase(value: string | null): string | null {
  const trimmed = normalizeOptionalTrimmed(value);
  return trimmed !== null ? trimmed.toUpperCase() : null;
}

function normalizeZeroBps(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function orderWatchlistInstrumentsForInsert(
  instruments: readonly WatchlistInstrument[],
): WatchlistInstrument[] {
  const byId = new Map<string, WatchlistInstrument>();
  for (const item of instruments) {
    byId.set(item.id, item);
  }

  const ordered: WatchlistInstrument[] = [];
  const visited = new Set<string>();

  const visit = (item: WatchlistInstrument): void => {
    if (visited.has(item.id)) {
      return;
    }
    visited.add(item.id);
    if (item.benchmarkInstrumentId !== null) {
      const parent = byId.get(item.benchmarkInstrumentId);
      if (parent !== undefined) {
        visit(parent);
      }
    }
    ordered.push(item);
  };

  for (const item of instruments) {
    visit(item);
  }

  return ordered;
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

    const accounts: Account[] =
      backup.schemaVersion === 4 || backup.schemaVersion === 5
        ? backup.data.accounts.map((item) => ({
            ...item,
            name: item.name.trim(),
            institution: item.institution.trim(),
            bucketKey: item.bucketKey,
            kidRiskLevel: item.kidRiskLevel,
            userId,
          }))
        : backup.data.accounts.map((item) => ({
            ...item,
            name: item.name.trim(),
            institution: item.institution.trim(),
            bucketKey: null,
            kidRiskLevel: null,
            userId,
          }));
    const vehicles: Vehicle[] =
      backup.schemaVersion === 5
        ? backup.data.vehicles.map((item) => ({
            ...item,
            name: item.name.trim(),
            institution: item.institution.trim(),
            isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
            yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
            bucketKey: item.bucketKey,
            kidRiskLevel: item.kidRiskLevel,
            userId,
          }))
        : backup.schemaVersion === 4
          ? backup.data.vehicles.map((item) => ({
              ...item,
              name: item.name.trim(),
              institution: item.institution.trim(),
              isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
              yahooTicker: null,
              bucketKey: item.bucketKey,
              kidRiskLevel: item.kidRiskLevel,
              userId,
            }))
          : backup.data.vehicles.map((item) => ({
              ...item,
              name: item.name.trim(),
              institution: item.institution.trim(),
              isinOrTicker: normalizeOptionalUppercase(item.isinOrTicker),
              yahooTicker: null,
              bucketKey: null,
              kidRiskLevel: null,
              userId,
            }));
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
      (item) => ({
        ...item,
        notes: normalizeOptionalTrimmed(item.notes),
        userId,
      }),
    );
    const goals: AnnualGoal[] = backup.data.goals.map((item) => ({
      ...item,
      name: item.name.trim(),
      userId,
      scopeIds: Array.from(new Set(item.scopeIds)),
    }));

    let analysisInstruments: AnalysisInstrument[];
    let instrumentAnnualReturns: InstrumentAnnualReturn[];
    let instrumentMonthlyReturns: InstrumentMonthlyReturn[];

    if (backup.schemaVersion === 1) {
      const benchmarkSeed = DefaultBenchmarkSeed.build({
        userId,
        nowIso,
        generateId: () => crypto.randomUUID(),
      });
      analysisInstruments = [benchmarkSeed.instrument];
      instrumentAnnualReturns = [...benchmarkSeed.annualReturns];
      instrumentMonthlyReturns = [];
    } else {
      analysisInstruments =
        backup.schemaVersion === 5
          ? backup.data.analysisInstruments.map((item) => ({
              ...item,
              name: item.name.trim(),
              isinOrTicker: normalizeOptionalTrimmed(item.isinOrTicker),
              yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
              benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
              notes: normalizeOptionalTrimmed(item.notes),
              userId,
            }))
          : backup.data.analysisInstruments.map((item) => ({
              ...item,
              name: item.name.trim(),
              isinOrTicker: normalizeOptionalTrimmed(item.isinOrTicker),
              yahooTicker: null,
              benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
              notes: normalizeOptionalTrimmed(item.notes),
              userId,
            }));
      instrumentAnnualReturns = backup.data.instrumentAnnualReturns.map(
        (item) => ({
          ...item,
          returnBps: normalizeZeroBps(item.returnBps),
          userId,
        }),
      );
      instrumentMonthlyReturns = backup.data.instrumentMonthlyReturns.map(
        (item) => ({
          ...item,
          returnBps:
            item.returnBps === null ? null : normalizeZeroBps(item.returnBps),
          userId,
        }),
      );

      const hasDefaultBenchmark = analysisInstruments.some(
        (item) => item.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
      );
      if (!hasDefaultBenchmark) {
        const benchmarkSeed = DefaultBenchmarkSeed.build({
          userId,
          nowIso,
          generateId: () => crypto.randomUUID(),
        });
        analysisInstruments.push(benchmarkSeed.instrument);
        instrumentAnnualReturns.push(...benchmarkSeed.annualReturns);
      }
    }

    let watchlistInstruments: WatchlistInstrument[];
    let watchlistLinks: WatchlistLink[];
    let watchlistTags: WatchlistTag[];
    let watchlistAnnualReturns: WatchlistAnnualReturn[];
    let watchlistMonthlyReturns: WatchlistMonthlyReturn[];

    if (backup.schemaVersion === 1 || backup.schemaVersion === 2) {
      const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
        userId,
        nowIso,
        generateId: () => crypto.randomUUID(),
      });
      watchlistInstruments = [wlBenchmarkSeed.instrument];
      watchlistLinks = [];
      watchlistTags = [];
      watchlistAnnualReturns = [...wlBenchmarkSeed.annualReturns];
      watchlistMonthlyReturns = [];
    } else {
      const mappedWlInstruments: WatchlistInstrument[] =
        backup.schemaVersion === 5
          ? backup.data.watchlistInstruments.map((item) => ({
              ...item,
              name: item.name.trim(),
              isin: normalizeOptionalUppercase(item.isin),
              ticker: normalizeOptionalUppercase(item.ticker),
              yahooTicker: normalizeOptionalUppercase(item.yahooTicker),
              morningstarId: normalizeOptionalUppercase(item.morningstarId),
              assetManager: normalizeOptionalTrimmed(item.assetManager),
              benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
              benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
              description: normalizeOptionalTrimmed(item.description),
              notes: normalizeOptionalTrimmed(item.notes),
              userId,
            }))
          : backup.data.watchlistInstruments.map((item) => ({
              ...item,
              name: item.name.trim(),
              isin: normalizeOptionalUppercase(item.isin),
              ticker: normalizeOptionalUppercase(item.ticker),
              yahooTicker: null,
              morningstarId: normalizeOptionalUppercase(item.morningstarId),
              assetManager: normalizeOptionalTrimmed(item.assetManager),
              benchmarkLabel: normalizeOptionalTrimmed(item.benchmarkLabel),
              benchmarkKey: normalizeOptionalTrimmed(item.benchmarkKey),
              description: normalizeOptionalTrimmed(item.description),
              notes: normalizeOptionalTrimmed(item.notes),
              userId,
            }));

      watchlistLinks = backup.data.watchlistLinks.map((item) => ({
        ...item,
        label: item.label.trim(),
        url: item.url.trim(),
        userId,
      }));
      watchlistTags = backup.data.watchlistTags.map((item) => {
        const normalized = normalizeWatchlistTag(item.tag);
        return {
          ...item,
          tag: normalized.tag,
          normalizedTag: normalized.normalizedTag,
          userId,
        };
      });
      watchlistAnnualReturns = backup.data.watchlistAnnualReturns.map(
        (item) => ({
          ...item,
          returnBps: normalizeZeroBps(item.returnBps),
          userId,
        }),
      );
      watchlistMonthlyReturns = backup.data.watchlistMonthlyReturns.map(
        (item) => ({
          ...item,
          returnBps:
            item.returnBps === null ? null : normalizeZeroBps(item.returnBps),
          userId,
        }),
      );

      const hasDefaultWatchlistBenchmark = mappedWlInstruments.some(
        (item) => item.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
      );
      if (!hasDefaultWatchlistBenchmark) {
        const wlBenchmarkSeed = DefaultBenchmarkSeed.buildWatchlist({
          userId,
          nowIso,
          generateId: () => crypto.randomUUID(),
        });
        mappedWlInstruments.push(wlBenchmarkSeed.instrument);
        watchlistAnnualReturns.push(...wlBenchmarkSeed.annualReturns);
      }

      watchlistInstruments =
        orderWatchlistInstrumentsForInsert(mappedWlInstruments);
    }

    const bucketTargets: BucketTarget[] =
      backup.schemaVersion === 4 || backup.schemaVersion === 5
        ? sortBucketTargetsCanonical(
            backup.data.bucketTargets.map((item) => ({
              ...item,
              userId,
            })),
          )
        : [];

    await this.unitOfWork.run(async (repos) => {
      // Orden estricto de borrado por FKs: hijos -> padres (15 tablas de datos)
      await repos.bucketTargets.deleteAllByUser(userId);
      await repos.watchlistMonthlyReturns.deleteAllByUser(userId);
      await repos.watchlistAnnualReturns.deleteAllByUser(userId);
      await repos.watchlistTags.deleteAllByUser(userId);
      await repos.watchlistLinks.deleteAllByUser(userId);
      await repos.watchlistInstruments.deleteAllByUser(userId);
      await repos.instrumentMonthlyReturns.deleteAllByUser(userId);
      await repos.instrumentAnnualReturns.deleteAllByUser(userId);
      await repos.analysisInstruments.deleteAllByUser(userId);
      await repos.transactions.deleteAllByUser(userId);
      await repos.monthlyFlows.deleteAllByUser(userId);
      await repos.valuations.deleteAllByUser(userId);
      await repos.goals.deleteAllByUser(userId);
      await repos.accounts.deleteAllByUser(userId);
      await repos.vehicles.deleteAllByUser(userId);

      // Orden estricto de inserción por FKs: padres -> hijos (16 tablas)
      await repos.settings.upsert(userId, restoredSettings);
      await repos.accounts.insertMany(userId, accounts);
      await repos.vehicles.insertMany(userId, vehicles);
      await repos.monthlyFlows.insertMany(userId, monthlyFlows);
      await repos.valuations.insertMany(userId, valuations);
      await repos.transactions.insertMany(userId, transactions);
      await repos.goals.insertMany(userId, goals);
      await repos.analysisInstruments.insertMany(userId, analysisInstruments);
      await repos.instrumentAnnualReturns.insertMany(
        userId,
        instrumentAnnualReturns,
      );
      await repos.instrumentMonthlyReturns.insertMany(
        userId,
        instrumentMonthlyReturns,
      );
      await repos.watchlistInstruments.insertMany(userId, watchlistInstruments);
      await repos.watchlistLinks.insertMany(userId, watchlistLinks);
      await repos.watchlistTags.insertMany(userId, watchlistTags);
      await repos.watchlistAnnualReturns.insertMany(
        userId,
        watchlistAnnualReturns,
      );
      await repos.watchlistMonthlyReturns.insertMany(
        userId,
        watchlistMonthlyReturns,
      );
      await repos.bucketTargets.insertMany(userId, bucketTargets);
    });

    return ImportBackupResponseSchema.parse({
      imported: true,
      counts,
    });
  }
}
