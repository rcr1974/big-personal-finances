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

export class GetBucketsOverviewUseCase {
  private readonly accountRepository: Pick<AccountRepository, "findAll">;
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findUpToMonth"
  >;
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  private readonly bucketTargetRepository: Pick<
    BucketTargetRepository,
    "findAll"
  >;
  private readonly clock: Clock;

  constructor(
    accountRepository: Pick<AccountRepository, "findAll">,
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">,
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
    bucketTargetRepository: Pick<BucketTargetRepository, "findAll">,
    clock: Clock,
  ) {
    this.accountRepository = accountRepository;
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.bucketTargetRepository = bucketTargetRepository;
    this.clock = clock;
  }

  async execute(userId: string): Promise<BucketsOverviewResponseDto> {
    const asOfMonth = this.clock.currentYearMonth();
    const asOfMonthStr = asOfMonth.toString();

    const [accounts, flows, vehicles, valuations, transactions, bucketTargets] =
      await Promise.all([
        this.accountRepository.findAll(userId, { includeArchived: true }),
        this.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
        this.vehicleRepository.findAll(userId, { includeArchived: true }),
        this.valuationRepository.findAll(userId),
        this.transactionRepository.findUpToMonth(userId, asOfMonthStr),
        this.bucketTargetRepository.findAll(userId),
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

    return BucketsOverviewResponseSchema.parse(overview);
  }
}
