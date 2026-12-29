import type { Account } from "@/domain/entities/Account";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  STRESS_SHOCK_MAX_BPS,
  STRESS_SHOCK_MIN_BPS,
  type EvaluateStressTestResponseDto,
  type StressTestEpisodeDto,
} from "@/shared/contracts/stress-test.contract";
import { evaluateCrisisReplay } from "./stress-test-crisis-replay";
import { normalizeZero } from "./stress-test-math";
import {
  DEFAULT_STRESS_SHOCK_BPS,
  STRESS_TEST_PROXY_CATALOG,
  SYSTEM_STRESS_EPISODES,
  mapCustomCrisisToEpisode,
} from "./stress-test-presets";
import { calculateLiquidityRunway } from "./stress-test-runway";
import {
  evaluateSensitivityScenario,
  resolveBenchmarkSeries,
} from "./stress-test-sensitivity";
import {
  buildVehicleContexts,
  resolveRequiredMonthlySeries,
  snapshotActiveAccounts,
  snapshotActiveVehicles,
} from "./stress-test-snapshot";

export interface EvaluateStressTestCalculatorInput {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[];
  readonly assumptions: readonly StressTestAssumption[];
  readonly customCrises: readonly CustomStressCrisis[];
  readonly asOfMonth: YearMonth;
  readonly shockBps?: number | undefined;
  readonly crisisId?: string | undefined;
  readonly customMonthlyExpenseCents?: number | null | undefined;
}

function validateAndNormalizeShockBps(raw: number | undefined): number {
  const shockBps = raw ?? DEFAULT_STRESS_SHOCK_BPS;
  if (
    !Number.isSafeInteger(shockBps) ||
    shockBps < STRESS_SHOCK_MIN_BPS ||
    shockBps > STRESS_SHOCK_MAX_BPS
  ) {
    throw new ValidationError(
      `El escenario de caída debe estar entre ${STRESS_SHOCK_MIN_BPS} y ${STRESS_SHOCK_MAX_BPS} bps.`,
      { field: "shockBps", value: shockBps },
    );
  }
  return normalizeZero(shockBps);
}

function validateCustomMonthlyExpense(
  raw: number | null | undefined,
): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (!Number.isSafeInteger(raw) || raw < 1) {
    throw new ValidationError(
      "El gasto mensual de referencia debe ser un importe entero positivo.",
      { field: "customMonthlyExpenseCents", value: raw },
    );
  }
  return raw;
}

function buildEpisodeListAndSelectActive(
  customCrises: readonly CustomStressCrisis[],
  requestedCrisisId: string | undefined,
): {
  readonly episodes: StressTestEpisodeDto[];
  readonly activeEpisode: StressTestEpisodeDto;
} {
  const sortedCustom = [...customCrises].sort((a, b) => {
    const peakCmp = a.peakMonth.localeCompare(b.peakMonth);
    if (peakCmp !== 0) {
      return peakCmp;
    }
    return a.name.localeCompare(b.name, "es-ES");
  });

  const episodes: StressTestEpisodeDto[] = [
    ...SYSTEM_STRESS_EPISODES,
    ...sortedCustom.map(mapCustomCrisisToEpisode),
  ];

  if (requestedCrisisId === undefined) {
    const defaultEpisode = episodes[0];
    if (defaultEpisode === undefined) {
      throw new NotFoundError("No hay episodios históricos configurados.");
    }
    return { episodes, activeEpisode: defaultEpisode };
  }

  const found = episodes.find((episode) => episode.id === requestedCrisisId);
  if (found === undefined) {
    throw new NotFoundError("Episodio histórico no encontrado.", {
      crisisId: requestedCrisisId,
    });
  }
  return { episodes, activeEpisode: found };
}

function buildWarnings(params: {
  readonly negativeAccountsCount: number;
  readonly unassignedAssetsCount: number;
}): string[] {
  const warnings: string[] = [];
  if (params.negativeAccountsCount > 0) {
    warnings.push(
      `Se han detectado ${params.negativeAccountsCount} cuenta(s) con saldo negativo: no se les aplica shock porcentual ni computan en el colchón de liquidez.`,
    );
  }
  if (params.unassignedAssetsCount > 0) {
    warnings.push(
      `Hay ${params.unassignedAssetsCount} activo(s) sin cubo asignado; se incluyen en «Sin asignar» con proxy de categoría inferido.`,
    );
  }
  return warnings;
}

export class StressTestCalculator {
  static evaluate(
    input: EvaluateStressTestCalculatorInput,
  ): EvaluateStressTestResponseDto {
    const shockBps = validateAndNormalizeShockBps(input.shockBps);
    const customMonthlyExpenseCents = validateCustomMonthlyExpense(
      input.customMonthlyExpenseCents,
    );
    const { episodes, activeEpisode } = buildEpisodeListAndSelectActive(
      input.customCrises,
      input.crisisId,
    );

    const accountsSnapshot = snapshotActiveAccounts({
      accounts: input.accounts,
      flows: input.flows,
      transactions: input.transactions,
      asOfMonth: input.asOfMonth,
    });

    const vehiclesSnapshot = snapshotActiveVehicles({
      vehicles: input.vehicles,
      valuations: input.valuations,
      asOfMonth: input.asOfMonth,
    });

    const { linkedInstrumentIdByVehicle, seriesByInstrument } =
      resolveRequiredMonthlySeries({
        positiveVehicles: vehiclesSnapshot.positiveVehicles,
        analysisInstruments: input.analysisInstruments,
        instrumentMonthlyReturns: input.instrumentMonthlyReturns,
      });

    const benchmarkResolved = resolveBenchmarkSeries(
      input.analysisInstruments,
      seriesByInstrument,
    );

    const vehicleContexts = buildVehicleContexts({
      positiveVehicles: vehiclesSnapshot.positiveVehicles,
      assumptions: input.assumptions,
      linkedInstrumentIdByVehicle,
      seriesByInstrument,
      benchmarkSeries: benchmarkResolved.series,
    });

    const sensitivity = evaluateSensitivityScenario({
      shockBps,
      vehicles: vehicleContexts,
      positiveAccounts: accountsSnapshot.positiveAccounts,
    });

    const crisisReplay = evaluateCrisisReplay({
      activeEpisode,
      allEpisodes: episodes,
      vehicles: vehicleContexts,
      positiveAccounts: accountsSnapshot.positiveAccounts,
      seriesByInstrument,
    });

    const safetyBucketCents =
      accountsSnapshot.safetyAccountsCents +
      vehiclesSnapshot.safetyVehiclesCents;

    const runway = calculateLiquidityRunway({
      safetyBucketCents,
      totalCashAccountsCents: accountsSnapshot.totalCashAccountsCents,
      flows: input.flows,
      asOfMonth: input.asOfMonth,
      customMonthlyExpenseCents,
      activeEpisodeRecoveryMonths: activeEpisode.recoveryMonths,
    });

    const warnings = buildWarnings({
      negativeAccountsCount: accountsSnapshot.negativeAccountsCount,
      unassignedAssetsCount:
        accountsSnapshot.unassignedAccountsCount +
        vehiclesSnapshot.unassignedVehiclesCount,
    });

    return {
      asOfMonth: input.asOfMonth.toString(),
      hasData: sensitivity.analyzedPortfolioCents > 0,
      benchmarkSeriesSource: benchmarkResolved.source,
      excludedZeroValueVehiclesCount:
        vehiclesSnapshot.excludedZeroValueVehiclesCount,
      negativeAccountsTotalCents: accountsSnapshot.negativeAccountsTotalCents,
      warnings,
      runway,
      sensitivity,
      crisisReplay,
      episodes,
      proxyCatalog: [...STRESS_TEST_PROXY_CATALOG],
    };
  }
}
