import {
  createMonthlyFlow,
  type MonthlyFlow,
} from "@/domain/entities/MonthlyFlow";
import { createValuation, type Valuation } from "@/domain/entities/Valuation";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  AppSettingsRepository,
  CapitalTransactionRepository,
  MonthlyFlowRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  MonthlyClosePayloadSchema,
  type MonthlyClosePayload,
  type MonthlyClosePayloadInput,
  type PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  assertNoDuplicatePayloadIds,
  assertNotFutureMonth,
  buildMonthlyCloseSummary,
  validateMonthlyClosePayloadTargets,
} from "./monthly-close-helpers";

export interface PreviewMonthlyCloseDeps {
  readonly accountRepository: Pick<AccountRepository, "findAll">;
  readonly monthlyFlowRepository: Pick<MonthlyFlowRepository, "findUpToMonth">;
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly transactionRepository: Pick<
    CapitalTransactionRepository,
    "findUpToMonth"
  >;
  readonly appSettingsRepository: Pick<AppSettingsRepository, "findByUserId">;
  readonly clock: Clock;
}

function simulateFlowsForMonth(params: {
  readonly userId: string;
  readonly targetMonthStr: string;
  readonly nowIso: string;
  readonly existingFlows: readonly MonthlyFlow[];
  readonly payloadFlows: MonthlyClosePayload["flows"];
}): MonthlyFlow[] {
  const simulated = new Map<string, MonthlyFlow>(
    params.existingFlows.map((flow) => [
      `${flow.accountId}:${flow.yearMonth}`,
      flow,
    ]),
  );

  for (const flowInput of params.payloadFlows) {
    const key = `${flowInput.accountId}:${params.targetMonthStr}`;
    const existing = simulated.get(key);
    simulated.set(
      key,
      createMonthlyFlow({
        id:
          existing?.id ??
          `preview-${flowInput.accountId}-${params.targetMonthStr}`,
        userId: params.userId,
        accountId: flowInput.accountId,
        yearMonth: params.targetMonthStr,
        incomeCents: flowInput.incomeCents,
        expenseCents: flowInput.expenseCents,
        adjustmentCents: flowInput.adjustmentCents,
        isClosed: existing?.isClosed ?? false,
        nowIso: params.nowIso,
      }),
    );
  }

  return Array.from(simulated.values());
}

function simulateValuationsForMonth(params: {
  readonly userId: string;
  readonly targetMonthStr: string;
  readonly nowIso: string;
  readonly existingValuations: readonly Valuation[];
  readonly payloadValuations: MonthlyClosePayload["valuations"];
}): Valuation[] {
  const simulated = new Map<string, Valuation>(
    params.existingValuations.map((val) => [
      `${val.vehicleId}:${val.yearMonth}`,
      val,
    ]),
  );

  for (const valInput of params.payloadValuations) {
    const key = `${valInput.vehicleId}:${params.targetMonthStr}`;
    const existing = simulated.get(key);
    simulated.set(
      key,
      createValuation({
        id:
          existing?.id ??
          `preview-${valInput.vehicleId}-${params.targetMonthStr}`,
        userId: params.userId,
        vehicleId: valInput.vehicleId,
        yearMonth: params.targetMonthStr,
        totalValueCents: valInput.totalValueCents,
        infoUnits: valInput.infoUnits,
        infoUnitPriceCents: valInput.infoUnitPriceCents,
        nowIso: params.nowIso,
      }),
    );
  }

  return Array.from(simulated.values());
}

export class PreviewMonthlyCloseUseCase {
  private readonly deps: PreviewMonthlyCloseDeps;

  constructor(deps: PreviewMonthlyCloseDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: MonthlyClosePayloadInput,
  ): Promise<PreviewMonthlyCloseResponseDto> {
    const parsed = MonthlyClosePayloadSchema.parse(input);
    assertNoDuplicatePayloadIds(parsed);

    const targetMonth = YearMonth.parse(parsed.yearMonth);
    assertNotFutureMonth(targetMonth, this.deps.clock.currentYearMonth());
    const targetMonthStr = targetMonth.toString();
    const nowIso = this.deps.clock.nowIso();

    const [
      accounts,
      flowsUpToMonth,
      vehicles,
      valuations,
      transactionsUpToMonth,
      settings,
    ] = await Promise.all([
      this.deps.accountRepository.findAll(userId, { includeArchived: true }),
      this.deps.monthlyFlowRepository.findUpToMonth(userId, targetMonthStr),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
      this.deps.transactionRepository.findUpToMonth(userId, targetMonthStr),
      this.deps.appSettingsRepository.findByUserId(userId),
    ]);

    validateMonthlyClosePayloadTargets({
      payload: parsed,
      accounts,
      vehicles,
      targetMonth,
      beforeStartFlowMessage:
        "No se puede previsualizar un flujo anterior al mes de inicio de la cuenta.",
      beforeStartValuationMessage:
        "No se puede previsualizar una valoración anterior al mes de inicio del vehículo.",
    });

    const appliedFlowsUpToMonth = simulateFlowsForMonth({
      userId,
      targetMonthStr,
      nowIso,
      existingFlows: flowsUpToMonth,
      payloadFlows: parsed.flows,
    });

    const appliedValuations = simulateValuationsForMonth({
      userId,
      targetMonthStr,
      nowIso,
      existingValuations: valuations,
      payloadValuations: parsed.valuations,
    });

    return buildMonthlyCloseSummary({
      accounts,
      existingFlowsUpToMonth: flowsUpToMonth,
      appliedFlowsUpToMonth,
      vehicles,
      existingValuations: valuations,
      appliedValuations,
      transactionsUpToMonth,
      settings,
      targetMonth,
    });
  }
}
