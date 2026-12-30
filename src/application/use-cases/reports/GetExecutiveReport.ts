import { loadCatalogLabelMaps } from "@/application/use-cases/settings/catalog-options.helpers";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AnnualGoalRepository,
  BucketTargetRepository,
  CapitalTransactionRepository,
  CatalogOptionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { validateExecutiveReportRange } from "@/domain/services/reports/executive-period.helpers";
import { ExecutiveReportBuilder } from "@/domain/services/reports/ExecutiveReportBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  ExecutiveReportQuerySchema,
  type ExecutiveReportQuery,
  type ExecutiveReportResponseDto,
} from "@/shared/contracts/reports.contract";

export interface GetExecutiveReportDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly bucketTargetRepository: Pick<BucketTargetRepository, "findAll">;
  readonly goalRepository: Pick<AnnualGoalRepository, "findByYear">;
  readonly catalogOptionRepository?:
    | Pick<CatalogOptionRepository, "findAll">
    | undefined;
  readonly clock: Clock;
}

export class GetExecutiveReportUseCase {
  private readonly deps: GetExecutiveReportDeps;

  constructor(deps: GetExecutiveReportDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: ExecutiveReportQuery,
  ): Promise<ExecutiveReportResponseDto> {
    const parsed = ExecutiveReportQuerySchema.parse(input);
    const fromMonth = YearMonth.parse(parsed.fromMonth);
    const toMonth = YearMonth.parse(parsed.toMonth);
    const currentMonth = this.deps.clock.currentYearMonth();

    validateExecutiveReportRange(fromMonth, toMonth, currentMonth);

    const toMonthStr = toMonth.toString();
    const [
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      goals,
      labelMaps,
    ] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findUpToMonth(userId, toMonthStr),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
      this.deps.transactionRepository.findUpToMonth(userId, toMonthStr),
      this.deps.bucketTargetRepository.findAll(userId),
      this.deps.goalRepository.findByYear(userId, toMonth.year),
      loadCatalogLabelMaps(this.deps.catalogOptionRepository, userId),
    ]);

    return ExecutiveReportBuilder.build({
      fromMonth,
      toMonth,
      currentMonth,
      generatedAt: this.deps.clock.nowIso(),
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      goals,
      vehicleTypeLabels: labelMaps?.vehicleTypeLabels,
    });
  }
}
