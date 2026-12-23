import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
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
import type { InstrumentDetailResponseDto } from "@/shared/contracts/instruments.contract";
import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export interface GetInstrumentDetailQuery {
  readonly year?: number | undefined;
}

function summarizeAnnualStats(
  instrumentId: string,
  entries: readonly InstrumentAnnualReturn[],
): InstrumentAnnualReturnStats | undefined {
  if (entries.length === 0) {
    return undefined;
  }
  let firstYear: number | null = null;
  let lastYear: number | null = null;
  for (const entry of entries) {
    if (firstYear === null || entry.year < firstYear) {
      firstYear = entry.year;
    }
    if (lastYear === null || entry.year > lastYear) {
      lastYear = entry.year;
    }
  }
  return {
    instrumentId,
    count: entries.length,
    firstYear,
    lastYear,
  };
}

function summarizeMonthlyStats(
  instrumentId: string,
  entries: readonly InstrumentMonthlyReturn[],
): InstrumentMonthlyReturnStats | undefined {
  if (entries.length === 0) {
    return undefined;
  }
  let firstYear: number | null = null;
  let lastYear: number | null = null;
  for (const entry of entries) {
    const year = YearMonth.parse(entry.yearMonth).year;
    if (firstYear === null || year < firstYear) {
      firstYear = year;
    }
    if (lastYear === null || year > lastYear) {
      lastYear = year;
    }
  }
  return {
    instrumentId,
    count: entries.length,
    firstYear,
    lastYear,
  };
}

export class GetInstrumentDetailUseCase {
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
    instrumentId: string,
    query?: GetInstrumentDetailQuery,
  ): Promise<InstrumentDetailResponseDto> {
    if (
      query?.year !== undefined &&
      (!Number.isSafeInteger(query.year) ||
        query.year < MIN_ANALYSIS_YEAR ||
        query.year > MAX_ANALYSIS_YEAR)
    ) {
      throw new ValidationError(
        `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
        { field: "year", value: query.year },
      );
    }

    await this.ensureDefaultBenchmark.execute(userId);

    const instrument = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );
    if (
      instrument === null ||
      (instrument.type !== "index" && instrument.linkedVehicleId === null)
    ) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }

    const [annualReturns, monthlyReturns, linkedVehicle] = await Promise.all([
      this.annualReturnRepository.findByInstrument(userId, instrumentId),
      this.monthlyReturnRepository.findByInstrument(userId, instrumentId),
      instrument.linkedVehicleId !== null
        ? this.vehicleRepository.findById(userId, instrument.linkedVehicleId)
        : Promise.resolve(null),
    ]);

    const instrumentDto = toAnalysisInstrumentDto(instrument, {
      linkedVehicleName: linkedVehicle?.name ?? null,
      stats: summarizeAnnualStats(instrumentId, annualReturns),
      monthlyStats: summarizeMonthlyStats(instrumentId, monthlyReturns),
    });

    return InstrumentAnalyticsCalculator.buildDetail({
      instrument: instrumentDto,
      annualReturns,
      monthlyReturns,
      selectedYear: query?.year,
    });
  }
}
