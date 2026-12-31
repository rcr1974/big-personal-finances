import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import {
  BucketsOverviewResponseSchema,
  type BucketsOverviewResponseDto,
} from "@/shared/contracts/buckets.contract";

export interface GetBucketsOverviewDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly bucketTargetRepository: Pick<BucketTargetRepository, "findAll">;
  readonly clock: Clock;
}

export class GetBucketsOverviewUseCase {
  private readonly deps: GetBucketsOverviewDeps;

  constructor(deps: GetBucketsOverviewDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<BucketsOverviewResponseDto> {
    const asOfMonth = this.deps.clock.currentYearMonth();
    const asOfMonthStr = asOfMonth.toString();

    const [accounts, flows, vehicles, valuations, transactions, bucketTargets] =
      await Promise.all([
        this.deps.accountRepository.findAll(userId, { includeArchived: true }),
        this.deps.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
        this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
        this.deps.valuationRepository.findAll(userId),
        this.deps.transactionRepository.findUpToMonth(userId, asOfMonthStr),
        this.deps.bucketTargetRepository.findAll(userId),
      ]);

    const overview = BucketsCalculator.calculateOverview({
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      asOfMonth,
    });

    return parseOutputDto(BucketsOverviewResponseSchema, overview);
  }
}
