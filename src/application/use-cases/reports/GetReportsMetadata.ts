import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  MonthlyFlowRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { findEarliestStartMonth } from "@/domain/services/reports/executive-period.helpers";
import type { ReportsMetadataResponseDto } from "@/shared/contracts/reports.contract";

export interface GetReportsMetadataDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly clock: Clock;
}

function buildAvailableYears(
  currentYear: number,
  earliestYear: number | null,
): number[] {
  const floorYear =
    earliestYear !== null && earliestYear <= currentYear
      ? earliestYear
      : currentYear;
  const years: number[] = [];
  for (let year = currentYear; year >= floorYear; year -= 1) {
    years.push(year);
  }
  return years;
}

export class GetReportsMetadataUseCase {
  private readonly deps: GetReportsMetadataDeps;

  constructor(deps: GetReportsMetadataDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<ReportsMetadataResponseDto> {
    const currentMonth = this.deps.clock.currentYearMonth();
    const currentMonthStr = currentMonth.toString();

    const [accounts, vehicles, flows] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findUpToMonth(userId, currentMonthStr),
    ]);

    let latestClosedMonth: string | null = null;
    for (const flow of flows) {
      if (!flow.isClosed) {
        continue;
      }
      if (latestClosedMonth === null || flow.yearMonth > latestClosedMonth) {
        latestClosedMonth = flow.yearMonth;
      }
    }

    const earliest = findEarliestStartMonth(accounts, vehicles);
    const earliestMonth = earliest?.toString() ?? null;
    const availableYears = buildAvailableYears(
      currentMonth.year,
      earliest?.year ?? null,
    );

    return {
      currentMonth: currentMonthStr,
      latestClosedMonth,
      earliestMonth,
      availableYears,
      hasData: accounts.length > 0 || vehicles.length > 0,
    };
  }
}
