import type { Clock } from "@/domain/ports/Clock";
import type {
  CapitalTransactionRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ChartRangeSchema,
  type ChartRange,
} from "@/shared/contracts/monthly-flows.contract";
import type { GetPortfolioOverviewResponseDto } from "@/shared/contracts/portfolio.contract";

export interface GetPortfolioOverviewOptions {
  readonly asOfMonth?: string | undefined;
  readonly range?: ChartRange | undefined;
  readonly includeArchived?: boolean | undefined;
}

export class GetPortfolioOverviewUseCase {
  private readonly vehicleRepository: Pick<
    VehicleRepository,
    "findAll" | "getHistoryVehicleIds"
  >;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  private readonly clock: Clock;

  constructor(
    vehicleRepository: Pick<
      VehicleRepository,
      "findAll" | "getHistoryVehicleIds"
    >,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<CapitalTransactionRepository, "findUpToMonth">,
    clock: Clock,
  ) {
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    options: GetPortfolioOverviewOptions = {},
  ): Promise<GetPortfolioOverviewResponseDto> {
    const targetMonth =
      options.asOfMonth !== undefined
        ? YearMonth.parse(options.asOfMonth)
        : this.clock.currentYearMonth();
    const range = ChartRangeSchema.parse(options.range ?? "1y");
    const includeArchived = options.includeArchived ?? false;

    const [vehicles, historyVehicleIds, valuations, transactions] =
      await Promise.all([
        this.vehicleRepository.findAll(userId, { includeArchived: true }),
        this.vehicleRepository.getHistoryVehicleIds(userId),
        this.valuationRepository.findAll(userId),
        this.transactionRepository.findUpToMonth(
          userId,
          targetMonth.toString(),
        ),
      ]);

    return PortfolioCalculator.calculatePortfolioOverview({
      vehicles,
      valuations,
      transactions,
      asOfMonth: targetMonth,
      range,
      includeArchived,
      historyVehicleIds,
    });
  }
}
