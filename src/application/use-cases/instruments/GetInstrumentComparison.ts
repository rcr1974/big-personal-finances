import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentAnnualReturnStats,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { InstrumentAnalyticsCalculator } from "@/domain/services/InstrumentAnalyticsCalculator";
import type { InstrumentComparisonResponseDto } from "@/shared/contracts/instruments.contract";
import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";

export interface GetInstrumentComparisonQuery {
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
}

function buildStatsByInstrument(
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

export class GetInstrumentComparisonUseCase {
  private readonly ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase;
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly annualReturnRepository: InstrumentAnnualReturnRepository;
  private readonly vehicleRepository: VehicleRepository;

  constructor(
    ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase,
    instrumentRepository: AnalysisInstrumentRepository,
    annualReturnRepository: InstrumentAnnualReturnRepository,
    vehicleRepository: VehicleRepository,
  ) {
    this.ensureDefaultBenchmark = ensureDefaultBenchmark;
    this.instrumentRepository = instrumentRepository;
    this.annualReturnRepository = annualReturnRepository;
    this.vehicleRepository = vehicleRepository;
  }

  async execute(
    userId: string,
    query?: GetInstrumentComparisonQuery,
  ): Promise<InstrumentComparisonResponseDto> {
    await this.ensureDefaultBenchmark.execute(userId);

    const [instruments, annualReturns, vehicles] = await Promise.all([
      this.instrumentRepository.findAll(userId),
      this.annualReturnRepository.findAll(userId),
      this.vehicleRepository.findAll(userId, { includeArchived: true }),
    ]);

    const vehicleNameById = new Map<string, string>();
    for (const vehicle of vehicles) {
      vehicleNameById.set(vehicle.id, vehicle.name);
    }

    const statsByInstrument = buildStatsByInstrument(annualReturns);

    const instrumentDtos = instruments.map((instrument) =>
      toAnalysisInstrumentDto(instrument, {
        linkedVehicleName:
          instrument.linkedVehicleId !== null
            ? (vehicleNameById.get(instrument.linkedVehicleId) ?? null)
            : null,
        stats: statsByInstrument.get(instrument.id),
      }),
    );

    return InstrumentAnalyticsCalculator.buildComparison({
      instruments: instrumentDtos,
      annualReturns,
      fromYear: query?.fromYear,
      toYear: query?.toYear,
      onlyCommonYears: query?.onlyCommonYears ?? false,
    });
  }
}
