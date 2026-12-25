import {
  BulkAssignBucketsUseCase,
  GetBucketsOverviewUseCase,
  UpdateBucketTargetsUseCase,
  type BulkAssignBucketsRepositories,
  type UpdateBucketTargetsRepositories,
} from "@/application/use-cases/buckets";
import type { Clock } from "@/domain/ports/Clock";
import type { AppDatabase } from "@/infrastructure/persistence/drizzle/client";
import { DrizzleAccountRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleAccountRepository";
import { DrizzleBucketTargetRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleBucketTargetRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";
import type { AppRepositories } from "./repositories.module";

export interface BucketsUseCases {
  readonly getOverview: GetBucketsOverviewUseCase;
  readonly updateTargets: UpdateBucketTargetsUseCase;
  readonly bulkAssign: BulkAssignBucketsUseCase;
}

export interface BucketsModuleDeps {
  readonly db: AppDatabase;
  readonly clock: Clock;
  readonly repos: Pick<
    AppRepositories,
    | "accounts"
    | "monthlyFlows"
    | "vehicles"
    | "valuations"
    | "transactions"
    | "bucketTargets"
  >;
}

export function createBucketsModule(deps: BucketsModuleDeps): BucketsUseCases {
  const { db, clock, repos } = deps;

  const bucketsUnitOfWork = new DrizzleUnitOfWork<
    UpdateBucketTargetsRepositories & BulkAssignBucketsRepositories
  >(db, (tx) => ({
    accounts: new DrizzleAccountRepository(tx),
    vehicles: new DrizzleVehicleRepository(tx),
    bucketTargets: new DrizzleBucketTargetRepository(tx),
  }));

  return {
    getOverview: new GetBucketsOverviewUseCase({
      accountRepository: repos.accounts,
      monthlyFlowRepository: repos.monthlyFlows,
      vehicleRepository: repos.vehicles,
      valuationRepository: repos.valuations,
      transactionRepository: repos.transactions,
      bucketTargetRepository: repos.bucketTargets,
      clock,
    }),
    updateTargets: new UpdateBucketTargetsUseCase(bucketsUnitOfWork, clock),
    bulkAssign: new BulkAssignBucketsUseCase(bucketsUnitOfWork, clock),
  };
}
