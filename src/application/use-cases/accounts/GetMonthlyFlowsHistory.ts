import type { Clock } from "@/domain/ports/Clock";
import type { MonthlyFlowRepository } from "@/domain/ports/repositories";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ChartRangeSchema,
  type ChartRange,
  type GetMonthlyFlowsHistoryResponseDto,
} from "@/shared/contracts/monthly-flows.contract";

export class GetMonthlyFlowsHistoryUseCase {
  private readonly monthlyFlowRepository: Pick<
    MonthlyFlowRepository,
    "findAll"
  >;
  private readonly clock: Clock;

  constructor(
    monthlyFlowRepository: Pick<MonthlyFlowRepository, "findAll">,
    clock: Clock,
  ) {
    this.monthlyFlowRepository = monthlyFlowRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    range: ChartRange = "1y",
  ): Promise<GetMonthlyFlowsHistoryResponseDto> {
    const validatedRange = ChartRangeSchema.parse(range);
    const flows = await this.monthlyFlowRepository.findAll(userId);

    let lastDataMonth: YearMonth | null = null;
    for (const flow of flows) {
      const ym = YearMonth.parse(flow.yearMonth);
      if (lastDataMonth === null || ym.isAfter(lastDataMonth)) {
        lastDataMonth = ym;
      }
    }

    const asOfMonth = lastDataMonth ?? this.clock.currentYearMonth();
    const points = BalanceCalculator.calculateMonthlyHistory(
      flows,
      validatedRange,
      asOfMonth,
    );

    return {
      range: validatedRange,
      points,
    };
  }
}
