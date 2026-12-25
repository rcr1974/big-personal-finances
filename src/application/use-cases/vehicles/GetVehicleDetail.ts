import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";
import { NotFoundError } from "@/domain/errors/DomainError";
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
import type { GetVehicleDetailResponseDto } from "@/shared/contracts/portfolio.contract";

export interface GetVehicleDetailOptions {
  readonly asOfMonth?: string | undefined;
  readonly range?: ChartRange | undefined;
}

export class GetVehicleDetailUseCase {
  private readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  private readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  private readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findAllWithNames"
  >;
  private readonly clock: Clock;

  constructor(
    vehicleRepository: Pick<VehicleRepository, "findAll">,
    valuationRepository: Pick<ValuationRepository, "findAll">,
    transactionRepository: Pick<
      CapitalTransactionRepository,
      "findAllWithNames"
    >,
    clock: Clock,
  ) {
    this.vehicleRepository = vehicleRepository;
    this.valuationRepository = valuationRepository;
    this.transactionRepository = transactionRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    vehicleId: string,
    options: GetVehicleDetailOptions = {},
  ): Promise<GetVehicleDetailResponseDto> {
    const targetMonth =
      options.asOfMonth !== undefined
        ? YearMonth.parse(options.asOfMonth)
        : this.clock.currentYearMonth();
    const range = ChartRangeSchema.parse(options.range ?? "1y");

    const allVehicles = await this.vehicleRepository.findAll(userId, {
      includeArchived: true,
    });
    const vehicle = allVehicles.find((item) => item.id === vehicleId);
    if (vehicle === undefined) {
      throw new NotFoundError("Vehículo no encontrado.", { vehicleId });
    }

    const [allValuations, transactionsWithNames] = await Promise.all([
      this.valuationRepository.findAll(userId),
      this.transactionRepository.findAllWithNames(userId, { vehicleId }),
    ]);

    const totalPortfolioValueCents =
      PortfolioCalculator.calculatePortfolioTotalValueAtMonth(
        allVehicles,
        allValuations,
        targetMonth,
      );

    const vehicleValuations = allValuations.filter(
      (val) => val.vehicleId === vehicleId,
    );
    const hasHistory =
      vehicleValuations.length > 0 || transactionsWithNames.length > 0;
    const rawTransactions = transactionsWithNames.map(
      (item) => item.transaction,
    );

    const detail = PortfolioCalculator.calculateVehicleDetail({
      vehicle,
      valuations: vehicleValuations,
      transactions: rawTransactions,
      asOfMonth: targetMonth,
      range,
      totalPortfolioValueCents,
      hasHistory,
    });

    const transactions = transactionsWithNames.map((item) =>
      toTransactionDto(item.transaction, {
        sourceAccountName: item.sourceAccountName,
        targetAccountName: item.targetAccountName,
        sourceVehicleName: item.sourceVehicleName,
        targetVehicleName: item.targetVehicleName,
      }),
    );

    return {
      asOfMonth: targetMonth.toString(),
      range,
      position: detail.position,
      vehicleHistory: detail.vehicleHistory,
      valuations: detail.valuations,
      transactions,
    };
  }
}
