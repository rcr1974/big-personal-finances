import {
  GetInstrumentXRayUseCase,
  SaveManualXRayCompositionUseCase,
  type SaveManualXRayCompositionRepositories,
} from "@/application/use-cases/enrichment";
import {
  DeleteTransactionUseCase,
  ListTransactionsUseCase,
  RecordTransactionUseCase,
  UpdateTransactionUseCase,
  type DeleteTransactionRepositories,
  type RecordTransactionRepositories,
  type UpdateTransactionRepositories,
} from "@/application/use-cases/transactions";
import {
  DeleteValuationUseCase,
  UpsertValuationUseCase,
  type DeleteValuationRepositories,
  type UpsertValuationRepositories,
} from "@/application/use-cases/valuations";
import {
  ArchiveVehicleUseCase,
  CreateVehicleUseCase,
  DeleteVehicleUseCase,
  GetPortfolioOverviewUseCase,
  GetVehicleDetailUseCase,
  ListVehiclesUseCase,
  UnarchiveVehicleUseCase,
  UpdateVehicleUseCase,
  type ArchiveVehicleRepositories,
  type CreateVehicleRepositories,
  type DeleteVehicleRepositories,
  type UpdateVehicleRepositories,
} from "@/application/use-cases/vehicles";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleAnnualGoalRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAnnualGoalRepository";
import { DrizzleCapitalTransactionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCapitalTransactionRepository";
import { DrizzleCatalogOptionRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleCatalogOptionRepository";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface VehiclesUseCases {
  readonly list: ListVehiclesUseCase;
  readonly create: CreateVehicleUseCase;
  readonly update: UpdateVehicleUseCase;
  readonly archive: ArchiveVehicleUseCase;
  readonly unarchive: UnarchiveVehicleUseCase;
  readonly remove: DeleteVehicleUseCase;
  readonly getXRay: GetInstrumentXRayUseCase;
  readonly saveXRay: SaveManualXRayCompositionUseCase;
}

export interface TransactionsUseCases {
  readonly list: ListTransactionsUseCase;
  readonly record: RecordTransactionUseCase;
  readonly update: UpdateTransactionUseCase;
  readonly remove: DeleteTransactionUseCase;
}

export interface ValuationsUseCases {
  readonly upsert: UpsertValuationUseCase;
  readonly remove: DeleteValuationUseCase;
}

export interface PortfolioUseCases {
  readonly getOverview: GetPortfolioOverviewUseCase;
  readonly getVehicleDetail: GetVehicleDetailUseCase;
}

export interface PortfolioModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "vehicles"
    | "transactions"
    | "valuations"
    | "catalogOptions"
    | "instrumentXraySnapshots"
  >;
}

export function createPortfolioModule(deps: PortfolioModuleDeps): {
  readonly vehicles: VehiclesUseCases;
  readonly transactions: TransactionsUseCases;
  readonly valuations: ValuationsUseCases;
  readonly portfolio: PortfolioUseCases;
} {
  const { db, clock, repos } = deps;

  const portfolioUnitOfWork = new DrizzleUnitOfWork<
    CreateVehicleRepositories &
      ArchiveVehicleRepositories &
      DeleteVehicleRepositories &
      UpdateVehicleRepositories &
      SaveManualXRayCompositionRepositories &
      RecordTransactionRepositories &
      UpdateTransactionRepositories &
      DeleteTransactionRepositories
  >(db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    annualGoals: new DrizzleAnnualGoalRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    transactions: new DrizzleCapitalTransactionRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
    catalogOptions: new DrizzleCatalogOptionRepository(tx),
    instrumentXraySnapshots: new DrizzleInstrumentXRaySnapshotRepository(tx),
  }));

  const valuationUnitOfWork = new DrizzleUnitOfWork<
    UpsertValuationRepositories & DeleteValuationRepositories
  >(db, (tx) => ({
    vehicles: new DrizzleVehicleRepository(tx),
    valuations: new DrizzleValuationRepository(tx),
  }));

  return {
    vehicles: {
      list: new ListVehiclesUseCase(repos.vehicles),
      create: new CreateVehicleUseCase(portfolioUnitOfWork, clock),
      update: new UpdateVehicleUseCase(portfolioUnitOfWork, clock),
      archive: new ArchiveVehicleUseCase(portfolioUnitOfWork, clock),
      unarchive: new UnarchiveVehicleUseCase(repos.vehicles, clock),
      remove: new DeleteVehicleUseCase(portfolioUnitOfWork),
      getXRay: new GetInstrumentXRayUseCase({
        vehicles: repos.vehicles,
        instrumentXraySnapshots: repos.instrumentXraySnapshots,
      }),
      saveXRay: new SaveManualXRayCompositionUseCase({
        unitOfWork: portfolioUnitOfWork,
        clock,
      }),
    },
    transactions: {
      list: new ListTransactionsUseCase(repos.transactions),
      record: new RecordTransactionUseCase(portfolioUnitOfWork, clock),
      update: new UpdateTransactionUseCase(portfolioUnitOfWork),
      remove: new DeleteTransactionUseCase(portfolioUnitOfWork),
    },
    valuations: {
      upsert: new UpsertValuationUseCase(valuationUnitOfWork, clock),
      remove: new DeleteValuationUseCase(valuationUnitOfWork, clock),
    },
    portfolio: {
      getOverview: new GetPortfolioOverviewUseCase(
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        clock,
      ),
      getVehicleDetail: new GetVehicleDetailUseCase(
        repos.vehicles,
        repos.valuations,
        repos.transactions,
        clock,
      ),
    },
  };
}
