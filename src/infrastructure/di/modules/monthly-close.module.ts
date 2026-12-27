import {
  CloseEmptyMonthUseCase,
  ExecuteMonthlyCloseUseCase,
  GetMonthlyCloseDraftUseCase,
  PreviewMonthlyCloseUseCase,
  SaveMonthlyCloseDraftUseCase,
  SuggestMonthlyCloseValuationsUseCase,
  type CloseEmptyMonthRepositories,
  type ExecuteMonthlyCloseRepositories,
  type SaveMonthlyCloseDraftRepositories,
} from "@/application/use-cases/monthly-close";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAppSettingsRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAppSettingsRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleMonthlyFlowRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleMonthlyFlowRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface MonthlyCloseUseCases {
  readonly getDraft: GetMonthlyCloseDraftUseCase;
  readonly preview: PreviewMonthlyCloseUseCase;
  readonly saveDraft: SaveMonthlyCloseDraftUseCase;
  readonly execute: ExecuteMonthlyCloseUseCase;
  readonly closeEmpty: CloseEmptyMonthUseCase;
  readonly suggestValuations: SuggestMonthlyCloseValuationsUseCase;
}

export interface MonthlyCloseModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly marketDataProvider: Pick<MarketDataProvider, "fetchDailySeries">;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "appSettings"
  >;
}

export function createMonthlyCloseModule(
  deps: MonthlyCloseModuleDeps,
): MonthlyCloseUseCases {
  const { db, clock, marketDataProvider, repos } = deps;

  const monthlyCloseUnitOfWork = new DrizzleUnitOfWork<
    SaveMonthlyCloseDraftRepositories &
      ExecuteMonthlyCloseRepositories &
      CloseEmptyMonthRepositories
  >(db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    monthlyFlows: new DrizzleMonthlyFlowRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
    transactions: new DrizzleCapitalTransactionRepository(tx),
    appSettings: new DrizzleAppSettingsRepository(tx),
  }));

  return {
    getDraft: new GetMonthlyCloseDraftUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      clock,
    }),
    preview: new PreviewMonthlyCloseUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      appSettingsRepository: repos.appSettings,
      clock,
    }),
    saveDraft: new SaveMonthlyCloseDraftUseCase(monthlyCloseUnitOfWork, clock),
    execute: new ExecuteMonthlyCloseUseCase(monthlyCloseUnitOfWork, clock),
    closeEmpty: new CloseEmptyMonthUseCase(monthlyCloseUnitOfWork, clock),
    suggestValuations: new SuggestMonthlyCloseValuationsUseCase({
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      marketDataProvider,
      clock,
    }),
  };
}
