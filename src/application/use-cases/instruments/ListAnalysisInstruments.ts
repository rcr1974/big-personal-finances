import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { ListAnalysisInstrumentsResponseDto } from "@/shared/contracts/instruments.contract";
import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import {
  sortAnalysisInstruments,
  toAnalysisInstrumentDto,
} from "@/application/use-cases/instruments/instrument-dto.mapper";

export class ListAnalysisInstrumentsUseCase {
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

  async execute(userId: string): Promise<ListAnalysisInstrumentsResponseDto> {
    await this.ensureDefaultBenchmark.execute(userId);

    const [
      instruments,
      annualStatsByInstrument,
      monthlyStatsByInstrument,
      vehicles,
    ] = await Promise.all([
      this.instrumentRepository.findAll(userId),
      this.annualReturnRepository.getStatsByInstrument(userId),
      this.monthlyReturnRepository.getStatsByInstrument(userId),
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

    const sorted = sortAnalysisInstruments(scopedInstruments);

    return {
      instruments: sorted.map((instrument) =>
        toAnalysisInstrumentDto(instrument, {
          linkedVehicleName:
            instrument.linkedVehicleId !== null
              ? (vehicleNameById.get(instrument.linkedVehicleId) ?? null)
              : null,
          stats: annualStatsByInstrument.get(instrument.id),
          monthlyStats: monthlyStatsByInstrument.get(instrument.id),
        }),
      ),
    };
  }
}
