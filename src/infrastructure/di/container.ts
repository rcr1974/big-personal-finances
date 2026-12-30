import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type { SpreadsheetGenerator } from "@/domain/ports/SpreadsheetGenerator";
import { SystemClock } from "@/infrastructure/clock/SystemClock";
import { httpLogger } from "@/infrastructure/http/logger";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { YahooFinanceMarketDataProvider } from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";
import {
  createDatabase,
  runMigrations,
  type AppDatabase,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import {
  createAccountsModule,
  type AccountsUseCases,
  type MonthlyFlowsUseCases,
} from "./modules/accounts.module";
import {
  createBackupSettingsModule,
  type BackupUseCases,
  type SettingsUseCases,
} from "./modules/backup-settings.module";
import {
  createBucketsModule,
  type BucketsUseCases,
} from "./modules/buckets.module";
import {
  createGoalsDashboardModule,
  type DashboardUseCases,
  type GoalsUseCases,
} from "./modules/goals-dashboard.module";
import {
  createInstrumentsModule,
  type InstrumentsUseCases,
} from "./modules/instruments.module";
import {
  createMarketDataModule,
  type MarketDataUseCases,
} from "./modules/market-data.module";
import {
  createMonthlyCloseModule,
  type MonthlyCloseUseCases,
} from "./modules/monthly-close.module";
import {
  createPortfolioModule,
  type PortfolioUseCases,
  type TransactionsUseCases,
  type ValuationsUseCases,
  type VehiclesUseCases,
} from "./modules/portfolio.module";
import {
  createRepositories,
  type AppRepositories,
} from "./modules/repositories.module";
import {
  createReportsModule,
  type ReportsUseCases,
} from "./modules/reports.module";
import {
  createRetirementModule,
  type RetirementUseCases,
} from "./modules/retirement.module";
import {
  createStressTestModule,
  type StressTestUseCases,
} from "./modules/stress-test.module";
import {
  createWatchlistModule,
  type WatchlistUseCases,
} from "./modules/watchlist.module";

export type {
  AccountsUseCases,
  AppRepositories,
  BackupUseCases,
  BucketsUseCases,
  DashboardUseCases,
  GoalsUseCases,
  InstrumentsUseCases,
  MarketDataUseCases,
  MonthlyCloseUseCases,
  MonthlyFlowsUseCases,
  PortfolioUseCases,
  ReportsUseCases,
  RetirementUseCases,
  SettingsUseCases,
  StressTestUseCases,
  TransactionsUseCases,
  ValuationsUseCases,
  VehiclesUseCases,
  WatchlistUseCases,
};

export interface CreateContainerOptions {
  readonly databaseUrl?: string;
  readonly clock?: Clock;
  readonly migrate?: boolean;
  readonly marketDataProvider?: MarketDataProvider;
  readonly spreadsheetGenerator?: SpreadsheetGenerator;
}

export interface AppUseCases {
  readonly accounts: AccountsUseCases;
  readonly monthlyFlows: MonthlyFlowsUseCases;
  readonly vehicles: VehiclesUseCases;
  readonly transactions: TransactionsUseCases;
  readonly valuations: ValuationsUseCases;
  readonly portfolio: PortfolioUseCases;
  readonly monthlyClose: MonthlyCloseUseCases;
  readonly goals: GoalsUseCases;
  readonly dashboard: DashboardUseCases;
  readonly settings: SettingsUseCases;
  readonly backup: BackupUseCases;
  readonly instruments: InstrumentsUseCases;
  readonly watchlist: WatchlistUseCases;
  readonly buckets: BucketsUseCases;
  readonly marketData: MarketDataUseCases;
  readonly reports: ReportsUseCases;
  readonly retirement: RetirementUseCases;
  readonly stressTest: StressTestUseCases;
}

export interface AppContainer {
  readonly db: AppDatabase;
  readonly connection: DatabaseConnection;
  readonly clock: Clock;
  readonly repositories: AppRepositories;
  readonly useCases: AppUseCases;
  close(): Promise<void>;
}

export function resolveDefaultMarketDataProvider(
  env: Readonly<Record<string, string | undefined>> = process.env,
): MarketDataProvider {
  if (env["CIERRE_FAKE_MARKET_DATA"] === "true") {
    const nodeEnv = env["NODE_ENV"] ?? "unset";
    if (
      nodeEnv === "production" &&
      env["CIERRE_ALLOW_FAKE_IN_PROD"] !== "true"
    ) {
      httpLogger.error("fake_market_data_blocked_in_production", { nodeEnv });
      throw new Error(
        "CIERRE_FAKE_MARKET_DATA=true no está permitido cuando NODE_ENV=production (salvo CIERRE_ALLOW_FAKE_IN_PROD=true).",
      );
    }

    httpLogger.warn("fake_market_data_enabled", { nodeEnv });
    return new FakeMarketDataProvider();
  }

  return new YahooFinanceMarketDataProvider();
}

export async function createContainer(
  options: CreateContainerOptions = {},
): Promise<AppContainer> {
  const databaseUrl = options.databaseUrl ?? "file:data/finanzas.db";
  const clock = options.clock ?? new SystemClock();
  const marketDataProvider: MarketDataProvider =
    options.marketDataProvider ?? resolveDefaultMarketDataProvider();
  const connection = await createDatabase(databaseUrl);

  if (options.migrate ?? true) {
    await runMigrations(connection.db);
  }

  const db = connection.db;
  const repositories = createRepositories(db);
  const { accounts, monthlyFlows } = createAccountsModule({
    db,
    clock,
    repos: repositories,
  });
  const { vehicles, transactions, valuations, portfolio } =
    createPortfolioModule({ db, clock, repos: repositories });
  const { goals, dashboard } = createGoalsDashboardModule({
    clock,
    repos: repositories,
  });
  const { settings, backup } = createBackupSettingsModule({
    db,
    clock,
    repos: repositories,
  });

  const useCases: AppUseCases = {
    accounts,
    monthlyFlows,
    vehicles,
    transactions,
    valuations,
    portfolio,
    monthlyClose: createMonthlyCloseModule({
      db,
      clock,
      marketDataProvider,
      repos: repositories,
    }),
    goals,
    dashboard,
    settings,
    backup,
    instruments: createInstrumentsModule({ db, clock, repos: repositories }),
    watchlist: createWatchlistModule({ db, clock, repos: repositories }),
    buckets: createBucketsModule({ db, clock, repos: repositories }),
    marketData: createMarketDataModule({
      db,
      clock,
      marketDataProvider,
      repos: repositories,
    }),
    reports: createReportsModule({
      clock,
      spreadsheetGenerator: options.spreadsheetGenerator,
      repos: repositories,
    }),
    retirement: createRetirementModule({
      db,
      clock,
      repos: repositories,
    }),
    stressTest: createStressTestModule({
      clock,
      repos: repositories,
    }),
  };

  return {
    db,
    connection,
    clock,
    repositories,
    useCases,
    async close(): Promise<void> {
      await connection.close();
    },
  };
}
