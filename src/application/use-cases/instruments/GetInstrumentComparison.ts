import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentAnnualReturnStats,
  InstrumentMonthlyReturnRepository,
  InstrumentMonthlyReturnStats,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { InstrumentAnalyticsCalculator } from "@/domain/services/InstrumentAnalyticsCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { InstrumentComparisonResponseDto } from "@/shared/contracts/instruments.contract";
import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";

export interface GetInstrumentComparisonQuery {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
}

function buildAnnualStatsByInstrument(
  annualReturns: readonly InstrumentAnnualReturn[],
): Map<string, InstrumentAnnualReturnStats> {
  const statsMap = new Map<
    string,
    { count: number; firstYear: number; lastYear: number }
  >();

  for (const entry of annualReturns) {
    const existing = statsMap.get(entry.instrumentId);
    if (existing === undefined) {
      statsMap.set(entry.instrumentId, {
        count: 1,
        firstYear: entry.year,
        lastYear: entry.year,
      });
    } else {
      existing.count += 1;
      if (entry.year < existing.firstYear) {
        existing.firstYear = entry.year;
      }
      if (entry.year > existing.lastYear) {
        existing.lastYear = entry.year;
      }
    }
  }

  const result = new Map<string, InstrumentAnnualReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, {
      instrumentId,
      count: stats.count,
      firstYear: stats.firstYear,
      lastYear: stats.lastYear,
    });
  }
  return result;
}

function buildMonthlyStatsByInstrument(
  monthlyReturns: readonly InstrumentMonthlyReturn[],
): Map<string, InstrumentMonthlyReturnStats> {
  const statsMap = new Map<
    string,
    { count: number; firstYear: number; lastYear: number }
  >();

  for (const entry of monthlyReturns) {
    const year = YearMonth.parse(entry.yearMonth).year;
    const existing = statsMap.get(entry.instrumentId);
    if (existing === undefined) {
      statsMap.set(entry.instrumentId, {
        count: 1,
        firstYear: year,
        lastYear: year,
      });
    } else {
      existing.count += 1;
      if (year < existing.firstYear) {
        existing.firstYear = year;
      }
      if (year > existing.lastYear) {
        existing.lastYear = year;
      }
    }
  }

  const result = new Map<string, InstrumentMonthlyReturnStats>();
  for (const [instrumentId, stats] of statsMap.entries()) {
    result.set(instrumentId, {
      instrumentId,
      count: stats.count,
      firstYear: stats.firstYear,
      lastYear: stats.lastYear,
    });
  }
  return result;
}

export class GetInstrumentComparisonUseCase {
  private readonly ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase;
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly annualReturnRepository: InstrumentAnnualReturnRepository;
  private readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;
  private readonly vehicleRepository: VehicleRepository;

  constructor(
    ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase,
    instrumentRepository: AnalysisInstrumentRepository,
    annualReturnRepository: InstrumentAnnualReturnRepository,
    monthlyReturnRepository: InstrumentMonthlyReturnRepository,
    vehicleRepository: VehicleRepository,
  ) {
    this.ensureDefaultBenchmark = ensureDefaultBenchmark;
    this.instrumentRepository = instrumentRepository;
    this.annualReturnRepository = annualReturnRepository;
    this.monthlyReturnRepository = monthlyReturnRepository;
    this.vehicleRepository = vehicleRepository;
  }

  async execute(
    userId: string,
    query?: GetInstrumentComparisonQuery,
  ): Promise<InstrumentComparisonResponseDto> {
    await this.ensureDefaultBenchmark.execute(userId);

    const [instruments, annualReturns, monthlyReturns, vehicles] =
      await Promise.all([
        this.instrumentRepository.findAll(userId),
        this.annualReturnRepository.findAll(userId),
        this.monthlyReturnRepository.findAll(userId),
        this.vehicleRepository.findAll(userId, { includeArchived: true }),
      ]);

    const vehicleNameById = new Map<string, string>();
    for (const vehicle of vehicles) {
      vehicleNameById.set(vehicle.id, vehicle.name);
    }

    const scopedInstruments = instruments.filter(
      (instrument) =>
        instrument.type === "index" || instrument.linkedVehicleId !== null,
    );
    const scopedInstrumentIds = new Set(scopedInstruments.map((i) => i.id));
    const scopedAnnualReturns = annualReturns.filter((r) =>
      scopedInstrumentIds.has(r.instrumentId),
    );
    const scopedMonthlyReturns = monthlyReturns.filter((r) =>
      scopedInstrumentIds.has(r.instrumentId),
    );

    const annualStatsByInstrument =
      buildAnnualStatsByInstrument(scopedAnnualReturns);
    const monthlyStatsByInstrument =
      buildMonthlyStatsByInstrument(scopedMonthlyReturns);

    const instrumentDtos = scopedInstruments.map((instrument) =>
      toAnalysisInstrumentDto(instrument, {
        linkedVehicleName:
          instrument.linkedVehicleId !== null
            ? (vehicleNameById.get(instrument.linkedVehicleId) ?? null)
            : null,
        stats: annualStatsByInstrument.get(instrument.id),
        monthlyStats: monthlyStatsByInstrument.get(instrument.id),
      }),
    );

    return InstrumentAnalyticsCalculator.buildComparison({
      instruments: instrumentDtos,
      annualReturns: scopedAnnualReturns,
      monthlyReturns: scopedMonthlyReturns,
      fromYear: query?.fromYear,
      toYear: query?.toYear,
      onlyCommonYears: query?.onlyCommonYears ?? false,
    });
  }
}
