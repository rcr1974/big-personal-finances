import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { CalculateRetirementDefaultsInput } from "@/domain/services/retirement/retirement-defaults";

export interface RetirementPatrimonialReadDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly clock: Clock;
}

export async function loadRetirementPatrimonialInput(
  deps: RetirementPatrimonialReadDeps,
  userId: string,
): Promise<CalculateRetirementDefaultsInput> {
  const asOfMonth = deps.clock.currentYearMonth();
  const asOfMonthStr = asOfMonth.toString();

  const [accounts, flows, vehicles, valuations, transactions] =
    await Promise.all([
      deps.accountRepository.findAll(userId, { includeArchived: true }),
      deps.monthlyFlowRepository.findUpToMonth(userId, asOfMonthStr),
      deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      deps.valuationRepository.findAll(userId),
      deps.transactionRepository.findUpToMonth(userId, asOfMonthStr),
    ]);

  return {
    accounts,
    flows,
    vehicles,
    valuations,
    transactions,
    asOfMonth,
  };
}
