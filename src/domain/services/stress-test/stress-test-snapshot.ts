import type { Account } from "@/domain/entities/Account";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import {
  buildAccountCascades,
  groupValuationsByVehicle,
} from "@/domain/services/buckets/buckets-math";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  MonthlyReturnSeriesResolver,
  type ResolvedMonthlySeries,
} from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { StressTestAssumptionDto } from "@/shared/contracts/stress-test.contract";
import type {
  AnalyzedAccountPosition,
  AnalyzedVehicleContext,
} from "./stress-test-aggregation";
import { normalizeZero } from "./stress-test-math";
import { resolveDefaultProxyKey } from "./stress-test-presets";
import { computeVehicleDiagnostics } from "./stress-test-sensitivity";

export interface SnapshotAccountsResult {
  readonly positiveAccounts: AnalyzedAccountPosition[];
  readonly negativeAccountsCount: number;
  readonly negativeAccountsTotalCents: number;
  readonly safetyAccountsCents: number;
  readonly totalCashAccountsCents: number;
  readonly unassignedAccountsCount: number;
}

export interface ActivePositiveVehicle {
  readonly vehicle: Vehicle;
  readonly currentValueCents: number;
}

export interface SnapshotVehiclesResult {
  readonly positiveVehicles: ActivePositiveVehicle[];
  readonly excludedZeroValueVehiclesCount: number;
  readonly safetyVehiclesCents: number;
  readonly unassignedVehiclesCount: number;
}

function mapAssumptionToDto(
  assumption: StressTestAssumption,
): StressTestAssumptionDto {
  return {
    id: assumption.id,
    vehicleId: assumption.vehicleId,
    mode: assumption.mode,
    proxyKey: assumption.proxyKey,
    manualSensitivityBps: assumption.manualSensitivityBps,
    manualCrisisShockBps: assumption.manualCrisisShockBps,
    notes: assumption.notes,
    updatedAt: assumption.updatedAt,
  };
}

export function snapshotActiveAccounts(params: {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
}): SnapshotAccountsResult {
  const { accounts, flows, transactions, asOfMonth } = params;
  const cascades = buildAccountCascades(accounts, flows, transactions, asOfMonth);
  const asOfMonthStr = asOfMonth.toString();

  const positiveAccounts: AnalyzedAccountPosition[] = [];
  let negativeAccountsCount = 0;
  let negativeAccountsTotalCents = 0;
  let safetyAccountsCents = 0;
  let totalCashAccountsCents = 0;
  let unassignedAccountsCount = 0;

  for (const account of accounts) {
    if (account.archivedAt !== null) {
      continue;
    }
    const closingBalanceCents =
      cascades.get(account.id)?.get(asOfMonthStr)?.closingBalanceCents ?? 0;

    if (closingBalanceCents < 0) {
      negativeAccountsCount += 1;
      negativeAccountsTotalCents += closingBalanceCents;
      continue;
    }
    if (closingBalanceCents === 0) {
      continue;
    }

    positiveAccounts.push({
      accountId: account.id,
      bucketKey: account.bucketKey,
      currentValueCents: closingBalanceCents,
    });
    totalCashAccountsCents += closingBalanceCents;
    if (account.bucketKey === "safety_liquidity") {
      safetyAccountsCents += closingBalanceCents;
    }
    if (account.bucketKey === null) {
      unassignedAccountsCount += 1;
    }
  }

  return {
    positiveAccounts,
    negativeAccountsCount,
    negativeAccountsTotalCents: normalizeZero(negativeAccountsTotalCents),
    safetyAccountsCents,
    totalCashAccountsCents,
    unassignedAccountsCount,
  };
}

export function snapshotActiveVehicles(params: {
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly asOfMonth: YearMonth;
}): SnapshotVehiclesResult {
  const { vehicles, valuations, asOfMonth } = params;
  const valuationsByVehicle = groupValuationsByVehicle(valuations);
  const positiveVehicles: ActivePositiveVehicle[] = [];
  let excludedZeroValueVehiclesCount = 0;
  let safetyVehiclesCents = 0;
  let unassignedVehiclesCount = 0;

  for (const vehicle of vehicles) {
    if (vehicle.archivedAt !== null) {
      continue;
    }
    const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      valuationsByVehicle.get(vehicle.id) ?? [],
      asOfMonth,
    );
    if (resolved.valueCents <= 0) {
      excludedZeroValueVehiclesCount += 1;
      continue;
    }
    positiveVehicles.push({
      vehicle,
      currentValueCents: resolved.valueCents,
    });
    if (vehicle.bucketKey === "safety_liquidity") {
      safetyVehiclesCents += resolved.valueCents;
    }
    if (vehicle.bucketKey === null) {
      unassignedVehiclesCount += 1;
    }
  }

  return {
    positiveVehicles,
    excludedZeroValueVehiclesCount,
    safetyVehiclesCents,
    unassignedVehiclesCount,
  };
}

export function resolveRequiredMonthlySeries(params: {
  readonly positiveVehicles: readonly ActivePositiveVehicle[];
  readonly analysisInstruments: readonly AnalysisInstrument[];
  readonly instrumentMonthlyReturns: readonly InstrumentMonthlyReturn[];
}): {
  readonly linkedInstrumentIdByVehicle: Map<string, string>;
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
} {
  const { positiveVehicles, analysisInstruments, instrumentMonthlyReturns } =
    params;
  const positiveVehicleIds = new Set(positiveVehicles.map((v) => v.vehicle.id));
  const linkedInstrumentIdByVehicle = new Map<string, string>();
  const instrumentIdsToResolve = new Set<string>();

  for (const instrument of analysisInstruments) {
    if (instrument.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY) {
      instrumentIdsToResolve.add(instrument.id);
    }
    if (
      instrument.linkedVehicleId !== null &&
      positiveVehicleIds.has(instrument.linkedVehicleId) &&
      !linkedInstrumentIdByVehicle.has(instrument.linkedVehicleId)
    ) {
      linkedInstrumentIdByVehicle.set(instrument.linkedVehicleId, instrument.id);
      instrumentIdsToResolve.add(instrument.id);
    }
  }

  const seriesByInstrument = MonthlyReturnSeriesResolver.resolveMany({
    instrumentIds: [...instrumentIdsToResolve],
    monthlyReturns: instrumentMonthlyReturns,
  });

  return { linkedInstrumentIdByVehicle, seriesByInstrument };
}

export function buildVehicleContexts(params: {
  readonly positiveVehicles: readonly ActivePositiveVehicle[];
  readonly assumptions: readonly StressTestAssumption[];
  readonly linkedInstrumentIdByVehicle: ReadonlyMap<string, string>;
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
  readonly benchmarkSeries: ResolvedMonthlySeries;
}): AnalyzedVehicleContext[] {
  const {
    positiveVehicles,
    assumptions,
    linkedInstrumentIdByVehicle,
    seriesByInstrument,
    benchmarkSeries,
  } = params;
  const assumptionByVehicle = new Map<string, StressTestAssumption>(
    assumptions.map((item) => [item.vehicleId, item]),
  );

  return positiveVehicles.map(({ vehicle, currentValueCents }) => {
    const assumption = assumptionByVehicle.get(vehicle.id) ?? null;
    const defaultProxyKey = resolveDefaultProxyKey({
      bucketKey: vehicle.bucketKey,
      vehicleType: vehicle.type,
      kidRiskLevel: vehicle.kidRiskLevel,
    });
    const effectiveProxyKey = assumption?.proxyKey ?? defaultProxyKey;
    const linkedInstrumentId =
      linkedInstrumentIdByVehicle.get(vehicle.id) ?? null;

    const diagnostics = computeVehicleDiagnostics({
      linkedInstrumentId,
      seriesByInstrument,
      benchmarkSeries,
    });

    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      vehicleType: vehicle.type,
      institution: vehicle.institution,
      bucketKey: vehicle.bucketKey,
      kidRiskLevel: vehicle.kidRiskLevel,
      currentValueCents,
      assumptionMode: assumption?.mode ?? "auto",
      effectiveProxyKey,
      assumption: assumption !== null ? mapAssumptionToDto(assumption) : null,
      diagnostics,
    };
  });
}
