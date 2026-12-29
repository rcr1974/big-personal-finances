import { loadCatalogLabelMaps } from "@/application/use-cases/settings/catalog-options.helpers";
import { ValidationError } from "@/domain/errors/DomainError";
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
import type { SpreadsheetGenerator } from "@/domain/ports/SpreadsheetGenerator";
import { LedgerWorkbookBuilder } from "@/domain/services/reports/LedgerWorkbookBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  LedgerReportQuerySchema,
  type LedgerReportQuery,
} from "@/shared/contracts/reports.contract";

export const XLSX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export interface GenerateLedgerWorkbookDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly bucketTargetRepository: Pick<BucketTargetRepository, "findAll">;
  readonly goalRepository: Pick<AnnualGoalRepository, "findAll">;
  readonly catalogOptionRepository?:
    | Pick<CatalogOptionRepository, "findAll">
    | undefined;
  readonly spreadsheetGenerator: SpreadsheetGenerator;
  readonly clock: Clock;
}

export interface GenerateLedgerWorkbookResult {
  readonly asOfMonth: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly content: Uint8Array;
}

export class GenerateLedgerWorkbookUseCase {
  private readonly deps: GenerateLedgerWorkbookDeps;

  constructor(deps: GenerateLedgerWorkbookDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: LedgerReportQuery = {},
  ): Promise<GenerateLedgerWorkbookResult> {
    const parsed = LedgerReportQuerySchema.parse(input);
    const currentMonth = this.deps.clock.currentYearMonth();
    const asOfMonth =
      parsed.asOfMonth !== undefined
        ? YearMonth.parse(parsed.asOfMonth)
        : currentMonth;

    if (asOfMonth.isAfter(currentMonth)) {
      throw new ValidationError(
        "El mes de corte del libro contable no puede ser posterior al mes actual.",
        {
          asOfMonth: asOfMonth.toString(),
          currentMonth: currentMonth.toString(),
        },
      );
    }

    const asOfMonthStr = asOfMonth.toString();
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
      this.deps.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
      this.deps.transactionRepository.findUpToMonth(userId, asOfMonthStr),
      this.deps.bucketTargetRepository.findAll(userId),
      this.deps.goalRepository.findAll(userId),
      loadCatalogLabelMaps(this.deps.catalogOptionRepository, userId),
    ]);

    const workbook = LedgerWorkbookBuilder.build({
      asOfMonth,
      currentMonth,
      generatedAt: this.deps.clock.nowIso(),
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      goals,
      accountTypeLabels: labelMaps?.accountTypeLabels,
      vehicleTypeLabels: labelMaps?.vehicleTypeLabels,
    });

    const content = await this.deps.spreadsheetGenerator.generate(workbook);

    return {
      asOfMonth: asOfMonthStr,
      filename: `fintrack-libro-contable-${asOfMonthStr}.xlsx`,
      mimeType: XLSX_MIME_TYPE,
      content,
    };
  }
}
