import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";
import { createTransactionalRepositories } from "@/infrastructure/di/modules/repositories.module";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

export interface InstrumentedUnitOfWorkOptions {
  readonly executedSteps: string[];
  readonly failStep: string;
  readonly failMessage: string;
}

type DataRepoKey = Exclude<keyof TransactionalRepositories, "settings">;

interface BulkUserRepo<TItem> {
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly TItem[]): Promise<void>;
}

function wrapBulkRepo<TItem, TRepo extends BulkUserRepo<TItem>>(
  name: DataRepoKey,
  repo: TRepo,
  options: InstrumentedUnitOfWorkOptions,
): TRepo {
  const deleteStep = `delete:${name}`;
  const insertStep = `insert:${name}`;
  return {
    ...repo,
    deleteAllByUser: async (userId: string) => {
      if (options.failStep === deleteStep) {
        throw new Error(options.failMessage);
      }
      await repo.deleteAllByUser(userId);
      options.executedSteps.push(deleteStep);
    },
    insertMany: async (userId: string, items: readonly TItem[]) => {
      if (options.failStep === insertStep) {
        throw new Error(options.failMessage);
      }
      await repo.insertMany(userId, items);
      options.executedSteps.push(insertStep);
    },
  };
}

export function createInstrumentedUnitOfWork(
  db: AppDatabase,
  options: InstrumentedUnitOfWorkOptions,
): DrizzleUnitOfWork<TransactionalRepositories> {
  return new DrizzleUnitOfWork<TransactionalRepositories>(db, (tx) => {
    const raw = createTransactionalRepositories(tx);
    return {
      accounts: wrapBulkRepo("accounts", raw.accounts, options),
      monthlyFlows: wrapBulkRepo("monthlyFlows", raw.monthlyFlows, options),
      vehicles: wrapBulkRepo("vehicles", raw.vehicles, options),
      valuations: wrapBulkRepo("valuations", raw.valuations, options),
      transactions: wrapBulkRepo("transactions", raw.transactions, options),
      goals: wrapBulkRepo("goals", raw.goals, options),
      settings: {
        ...raw.settings,
        upsert: async (userId, settings) => {
          if (options.failStep === "upsert:settings") {
            throw new Error(options.failMessage);
          }
          await raw.settings.upsert(userId, settings);
          options.executedSteps.push("upsert:settings");
        },
      },
      catalogOptions: wrapBulkRepo(
        "catalogOptions",
        raw.catalogOptions,
        options,
      ),
      analysisInstruments: wrapBulkRepo(
        "analysisInstruments",
        raw.analysisInstruments,
        options,
      ),
      instrumentAnnualReturns: wrapBulkRepo(
        "instrumentAnnualReturns",
        raw.instrumentAnnualReturns,
        options,
      ),
      instrumentMonthlyReturns: wrapBulkRepo(
        "instrumentMonthlyReturns",
        raw.instrumentMonthlyReturns,
        options,
      ),
      watchlistInstruments: wrapBulkRepo(
        "watchlistInstruments",
        raw.watchlistInstruments,
        options,
      ),
      watchlistLinks: wrapBulkRepo(
        "watchlistLinks",
        raw.watchlistLinks,
        options,
      ),
      watchlistTags: wrapBulkRepo("watchlistTags", raw.watchlistTags, options),
      watchlistAnnualReturns: wrapBulkRepo(
        "watchlistAnnualReturns",
        raw.watchlistAnnualReturns,
        options,
      ),
      watchlistMonthlyReturns: wrapBulkRepo(
        "watchlistMonthlyReturns",
        raw.watchlistMonthlyReturns,
        options,
      ),
      bucketTargets: wrapBulkRepo("bucketTargets", raw.bucketTargets, options),
      instrumentXraySnapshots: wrapBulkRepo(
        "instrumentXraySnapshots",
        raw.instrumentXraySnapshots,
        options,
      ),
      instrumentDividendSnapshots: wrapBulkRepo(
        "instrumentDividendSnapshots",
        raw.instrumentDividendSnapshots,
        options,
      ),
      stressTestAssumptions: wrapBulkRepo(
        "stressTestAssumptions",
        raw.stressTestAssumptions,
        options,
      ),
      stressTestCustomCrises: wrapBulkRepo(
        "stressTestCustomCrises",
        raw.stressTestCustomCrises,
        options,
      ),
      retirementScenarios: wrapBulkRepo(
        "retirementScenarios",
        raw.retirementScenarios,
        options,
      ),
      marketFundSheets: wrapBulkRepo(
        "marketFundSheets",
        raw.marketFundSheets,
        options,
      ),
      marketFundMonthlyQuotes: wrapBulkRepo(
        "marketFundMonthlyQuotes",
        raw.marketFundMonthlyQuotes,
        options,
      ),
    };
  });
}
